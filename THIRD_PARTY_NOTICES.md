# 제3자 고지 사항

이 프로젝트는 GNU GPL v3(`LICENSE`)로 배포해요. 아래 구성 요소는 각자의 라이선스를 따라요.

| 구성 요소 | 버전·출처 | 라이선스 | 근거 |
|---|---|---|---|
| Stockfish.js (Stockfish WASM 빌드, `stockfish-19-lite-single`) | npm `stockfish` 19.0.1, https://github.com/nmrugg/stockfish.js (엔진 원본: https://github.com/official-stockfish/Stockfish) | GPL-3.0 | `node_modules/stockfish/package.json`의 `license`, 엔진 파일 머리말 "License: GPLv3", 패키지의 `Copying.txt` |
| chess.js | npm `chess.js` 1.4.0 (Jeff Hlywa) | BSD-2-Clause | `node_modules/chess.js/package.json`, `LICENSE` |
| Lichess 오프닝 데이터 (`src/openings/data/*.tsv`, `*-openings.json`) | https://github.com/lichess-org/chess-openings (2026-11-05 가져옴) | CC0 1.0 | `src/openings/data/README.md`, `COPYING.txt`(CC0 1.0 원문 보관) |
| Lichess 퍼즐 데이터베이스 (`src/puzzles/data/pack.json`, 약 510개 발췌) | https://database.lichess.org/#puzzles | CC0 1.0 | 업스트림 페이지의 "Database exports are released under the Creative Commons CC0 license" 문구로 확인했어요(2026-11-16). `pack.json`의 `sourceLicense: "CC0-1.0"`와도 일치해요. |
| Gowun Batang (글꼴) | Google Fonts에서 실행 시 불러옴 (`index.html`). 원본: https://github.com/yangheeryu/Gowun-Batang | SIL Open Font License 1.1 | google/fonts 저장소 `ofl/gowunbatang/OFL.txt`의 "Copyright 2021 The Gowun Batang Project Authors"와 OFL 1.1 문구로 확인했어요(2026-11-16). 글꼴 파일은 이 저장소에 포함하지 않아요. |
| 기물 SVG (`src/pieces/`) | 이 프로젝트에 포함된 단순 도형 SVG 12개. 제3자 기물 세트에서 가져오지 않았어요. | 이 프로젝트와 같음(GPL-3.0) | 파일에 제3자 출처·저작자 표기가 없고 최초 커밋(작성자 juwjang)에 포함돼 있어요. |
| 아이콘 (`src/ui/icons.ts`) | 메뉴와 버튼에 쓰는 선 아이콘 20개. 이 앱용으로 직접 그렸고 제3자 아이콘 세트에서 가져오지 않았어요. | 이 프로젝트와 같음(GPL-3.0) | 2026-12-22에 좌표를 직접 써서 추가했어요. |

## 외부 요청

앱은 글꼴을 받기 위해 `fonts.googleapis.com`과 `fonts.gstatic.com`에 접속해요. 이때 방문자의 IP 주소 등이 Google에 전달돼요. 글꼴을 내려받지 못하면 시스템 명조 계열 글꼴로 표시돼요. 그 밖의 데이터(진도, 대국, 설정)는 모두 브라우저 안의 IndexedDB에만 저장되고 서버로 보내지 않아요.
