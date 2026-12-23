import { Board } from "./board/Board";
import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/walnut.css";
import "./styles/controls.css";

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("앱 시작 요소를 찾을 수 없습니다.");
new Board(root);

// 설치형 앱과 오프라인 사용을 위한 등록이에요. 개발 서버에서는 저장본이 수정한 코드를 가리지 않게 등록하지 않아요.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
}
