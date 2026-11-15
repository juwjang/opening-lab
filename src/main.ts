import { Board } from "./board/Board";
import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/walnut.css";

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("앱 시작 요소를 찾을 수 없습니다.");
new Board(root);
