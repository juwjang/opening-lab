# 제3자 고지 사항

이 프로젝트는 GNU GPL v3(`LICENSE`)로 배포해요. 아래 구성 요소는 각자의 라이선스를 따라요.

| 구성 요소 | 버전·출처 | 라이선스 | 근거 |
|---|---|---|---|
| Stockfish.js (Stockfish WASM 빌드, `stockfish-19-lite-single`) | npm `stockfish` 19.0.1, https://github.com/nmrugg/stockfish.js (엔진 원본: https://github.com/official-stockfish/Stockfish) | GPL-3.0 | `node_modules/stockfish/package.json`의 `license`, 엔진 파일 머리말 "License: GPLv3", 패키지의 `Copying.txt` |
| chess.js | npm `chess.js` 1.4.0 (Jeff Hlywa) | BSD-2-Clause | `node_modules/chess.js/package.json`, `LICENSE` |
| Lichess 오프닝 데이터 (`src/openings/data/*.tsv`, `*-openings.json`) | https://github.com/lichess-org/chess-openings (2026-11-05 가져옴) | CC0 1.0 | `src/openings/data/README.md`, `COPYING.txt`(CC0 1.0 원문 보관) |
| Lichess 퍼즐 데이터베이스 (`src/puzzles/data/pack.json`, 약 510개 발췌) | https://database.lichess.org/#puzzles | CC0 1.0 | `pack.json`의 `sourceLicense: "CC0-1.0"`(`scripts/build-puzzle-pack.mjs`가 기록). 원문 라이선스 문구는 이 저장소에 없으니 업스트림에서 확인이 필요해요. |
| Gowun Batang (글꼴) | Google Fonts에서 실행 시 불러옴 (`index.html`) | SIL Open Font License 1.1 | 저장소에 글꼴 파일이 없어 로컬에서 확인하지 못했어요. Google Fonts의 표기를 따른 것이라 업스트림 확인이 필요해요. |
| 기물 SVG (`src/pieces/`) | 이 프로젝트에서 작성 | 이 프로젝트와 같음(GPL-3.0) | 파일에 제3자 출처 표기가 없고 최초 커밋(작성자 juwjang)에 포함돼 있어요. |

## 외부 요청

앱은 글꼴을 받기 위해 `fonts.googleapis.com`과 `fonts.gstatic.com`에 접속해요. 이때 방문자의 IP 주소 등이 Google에 전달돼요. 글꼴을 내려받지 못하면 시스템 명조 계열 글꼴로 표시돼요. 그 밖의 데이터(진도, 대국, 설정)는 모두 브라우저 안의 IndexedDB에만 저장되고 서버로 보내지 않아요.
