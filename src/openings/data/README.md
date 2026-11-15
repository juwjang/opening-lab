# Lichess 오프닝 데이터

- 출처: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings)
- 가져온 날짜: 2026-11-05
- 라이선스: CC0 1.0. 원문은 `COPYING.txt`에 보관했습니다.
- `a.tsv`–`e.tsv`를 `scripts/build-lichess-openings.mjs`로 UCI 수순 JSON으로 변환합니다.
- 생성된 데이터는 ECO와 오프닝 이름, 이동 수순을 유지합니다. 학습 단계는 수순 길이를 기준으로 앱에서 기초·초급·중급·고급·전문으로 나눕니다.

이 자료는 공개 오프닝 이름과 대표 수순 모음입니다. 모든 실제 변형, 전치 수순, 최신 엔진 이론을 망라한다는 뜻은 아닙니다. 더 세밀한 레퍼토리는 앱의 PGN 가져오기로 추가할 수 있습니다.
