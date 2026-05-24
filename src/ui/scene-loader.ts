import type { Vec2 } from "../types";

export type TestScene = {
  id: string;
  name: string;
  mode: "forward" | "inverse";
  cue: Vec2;
  object: Vec2;
  pocket: number;
  useBank?: boolean;
  target?: Vec2;
  expected: string;
};

export async function loadScenes(): Promise<TestScene[]> {
  const res = await fetch("/test-scenes.json");
  if (!res.ok) throw new Error(`Failed to load /test-scenes.json: ${res.status}`);
  const data = (await res.json()) as { scenes: TestScene[] };
  return data.scenes;
}

export function attachSceneLoader(
  container: HTMLElement,
  scenes: TestScene[],
  onLoad: (scene: TestScene) => void,
): void {
  container.classList.add("scene-loader");
  container.innerHTML = `
    <label class="scene-loader-label" for="scene-select">Cảnh thử nghiệm</label>
    <select id="scene-select" class="scene-select">
      <option value="">— chọn —</option>
      ${scenes.map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join("")}
    </select>
    <p class="scene-expected" id="scene-expected"></p>
  `;
  const select = container.querySelector<HTMLSelectElement>("#scene-select");
  const expected = container.querySelector<HTMLElement>("#scene-expected");
  if (!select || !expected) throw new Error("scene loader DOM failed to mount");

  select.addEventListener("change", () => {
    const id = select.value;
    if (!id) {
      expected.textContent = "";
      return;
    }
    const scene = scenes.find((s) => s.id === id);
    if (!scene) return;
    expected.textContent = scene.expected;
    onLoad(scene);
  });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => {
    switch (c) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      default: return "&#39;";
    }
  });
}
