import { expect, it } from 'vitest'
import { doneLine } from './done-line'

it('says what a finished window got done, in its own first real sentence', () => {
  expect(
    doneLine('정식 앱을 **2.2.3으로 교체했고** 릴리즈도 올렸습니다. 이제 폴더 이름이 나옵니다.')
  ).toEqual({
    done: '정식 앱을 2.2.3으로 교체했고 릴리즈도 올렸습니다.',
    rest: '이제 폴더 이름이 나옵니다.'
  })
  expect(
    doneLine('## 결과 네. 완료했습니다. [시장 지도](https://a.b/c)를 만들었습니다.').done
  ).toBe('결과 네. 완료했습니다. 시장 지도를 만들었습니다.')
  expect(doneLine('가'.repeat(200)).done).toHaveLength(110)
  expect(doneLine(undefined)).toEqual({ done: '', rest: '' })
})
