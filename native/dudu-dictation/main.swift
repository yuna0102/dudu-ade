// Dictation with the speech engine built into macOS. Audio stays on this Mac.
// stdin: 16 kHz mono Float32. stdout: one JSON object per line: ready, partial, final, error, stopped.
import AVFoundation
import Foundation
import Speech

func emit(_ type: String, _ fields: [String: Any] = [:]) {
  var line = fields
  line["type"] = type
  if let data = try? JSONSerialization.data(withJSONObject: line) {
    FileHandle.standardOutput.write(data + Data([10]))
  }
}

func fail(_ code: String) -> Never {
  emit("error", ["error": code])
  exit(1)
}

typealias Part = (start: Double, text: AttributedString, final: Bool)

/// What one language made of the sound so far. Both listen; the one surer of its words is shown.
actor Transcript {
  private var done: [String: [(start: Double, text: String, sure: Double)]] = [:]
  private var open: [String: (text: String, sure: Double)] = [:]
  private let main: String

  init(main: String) { self.main = main }

  func add(_ language: String, start: Double, text: String, sure: Double, final: Bool) {
    if final {
      done[language, default: []].append((start, text, sure))
      open[language] = nil
    } else {
      open[language] = (text, sure)
    }
  }

  private func score(_ language: String) -> Double {
    var words = 0.0
    var total = 0.0
    for part in done[language, default: []].map({ ($0.text, $0.sure) })
      + (open[language].map { [($0.text, $0.sure)] } ?? [])
    {
      let weight = Double(part.0.count)
      words += weight
      total += weight * part.1
    }
    return words > 0 ? total / words : 0
  }

  func text() -> String {
    let languages = Set(done.keys).union(open.keys)
    // The user's own language wins unless the other is clearly surer.
    let best = languages.max { a, b in
      score(a) + (a == main ? 0.12 : 0) < score(b) + (b == main ? 0.12 : 0)
    }
    guard let best else { return "" }
    let parts = done[best, default: []].map(\.text) + [open[best]?.text ?? ""]
    return parts.joined().trimmingCharacters(in: .whitespacesAndNewlines)
  }

  func debug() -> String {
    Set(done.keys).union(open.keys).map { "\($0) \(score($0))" }.joined(separator: ", ")
  }
}

func confidence(_ text: AttributedString) -> Double {
  var total = 0.0
  var count = 0.0
  for run in text.runs {
    if let sure = run.transcriptionConfidence {
      let weight = Double(text[run.range].characters.count)
      total += sure * weight
      count += weight
    }
  }
  return count > 0 ? total / count : 0
}

func listen(_ locales: [Locale]) async throws {
  let main = locales[0].identifier
  let transcript = Transcript(main: main)
  var heard: [(module: any SpeechModule, read: @Sendable () async throws -> Void)] = []
  func read<Results: AsyncSequence & Sendable>(
    _ results: Results, _ name: String, _ part: @escaping @Sendable (Results.Element) -> Part
  ) -> @Sendable () async throws -> Void {
    {
      for try await result in results {
        let (start, words, final) = part(result)
        await transcript.add(
          name, start: start, text: String(words.characters), sure: confidence(words), final: final)
        emit("partial", ["text": await transcript.text()])
      }
    }
  }
  for (index, wanted) in locales.enumerated() {
    let name = wanted.identifier
    let has = { (list: [Locale]) in
      list.contains { $0.identifier(.bcp47) == wanted.identifier(.bcp47) }
    }
    let ready = await has(SpeechTranscriber.installedLocales)
    if ready || index == 0 {
      guard let locale = await SpeechTranscriber.supportedLocale(equivalentTo: wanted) else {
        fail("language-not-supported")
      }
      let module = SpeechTranscriber(
        locale: locale, transcriptionOptions: [], reportingOptions: [.volatileResults],
        attributeOptions: [.transcriptionConfidence])
      if !ready {
        emit("installing")
        do {
          try await AssetInventory.assetInstallationRequest(supporting: [module])?
            .downloadAndInstall()
        } catch { fail("language-download-failed") }
      }
      heard.append((module, read(module.results, name) { ($0.range.start.seconds, $0.text, $0.isFinal) }))
    } else if await has(DictationTranscriber.installedLocales) {
      // A second language is used only when macOS already has it; nothing is downloaded for it.
      let module = DictationTranscriber(
        locale: wanted, contentHints: [], transcriptionOptions: [],
        reportingOptions: [.volatileResults], attributeOptions: [.transcriptionConfidence])
      heard.append((module, read(module.results, name) { ($0.range.start.seconds, $0.text, $0.isFinal) }))
    }
  }
  let modules = heard.map(\.module)
  let analyzer = SpeechAnalyzer(modules: modules)
  guard
    let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: modules),
    let source = AVAudioFormat(
      commonFormat: .pcmFormatFloat32, sampleRate: 16_000, channels: 1, interleaved: false),
    let converter = AVAudioConverter(from: source, to: format)
  else { fail("audio-format") }
  let (input, feed) = AsyncStream<AnalyzerInput>.makeStream()

  let readers = heard.map { entry in Task { try await entry.read() } }
  let words = CommandLine.arguments.filter { $0.hasPrefix("--word=") }.map { String($0.dropFirst(7)) }
  if !words.isEmpty {
    let context = AnalysisContext()
    context.contextualStrings[.general] = words
    try? await analyzer.setContext(context)
  }
  try await analyzer.start(inputSequence: input)
  emit("ready")

  let reader = Thread {
    var rest = Data()
    while true {
      let data = FileHandle.standardInput.availableData
      if data.isEmpty { break }
      rest.append(data)
      let count = rest.count / 4
      if count < 1_600 { continue }
      let frames = AVAudioPCMBuffer(pcmFormat: source, frameCapacity: AVAudioFrameCount(count))!
      frames.frameLength = AVAudioFrameCount(count)
      rest.withUnsafeBytes { bytes in
        _ = memcpy(frames.floatChannelData![0], bytes.baseAddress!, count * 4)
      }
      rest = Data(rest.dropFirst(count * 4))
      let room = AVAudioFrameCount(Double(count) * format.sampleRate / 16_000) + 16
      let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: room)!
      var given = false
      converter.convert(to: out, error: nil) { _, status in
        status.pointee = given ? .noDataNow : .haveData
        defer { given = true }
        return given ? nil : frames
      }
      feed.yield(AnalyzerInput(buffer: out))
    }
    feed.finish()
  }
  reader.start()

  for await _ in AsyncStream<Void>(unfolding: {
    while !reader.isFinished { try? await Task.sleep(for: .milliseconds(20)) }
    return nil
  }) {}
  try await analyzer.finalizeAndFinishThroughEndOfInput()
  for task in readers { try? await task.value }
  if CommandLine.arguments.contains("--debug") {
    FileHandle.standardError.write(Data((await transcript.debug() + "\n").utf8))
  }
  emit("final", ["text": await transcript.text()])
  emit("stopped")
}

/// The user's own language first, English beside it.
let wanted = Locale.preferredLanguages
let own = wanted.first { $0.hasPrefix("ko") } == nil ? (wanted.first ?? "ko-KR") : "ko-KR"
let locales = (own.hasPrefix("en") ? [own] : [own, "en-US"]).map { Locale(identifier: $0) }
Task {
  guard SpeechTranscriber.isAvailable else { fail("not-available") }
  do {
    try await listen(Array(locales))
    exit(0)
  } catch {
    fail("engine: \(error.localizedDescription)")
  }
}
RunLoop.main.run()
