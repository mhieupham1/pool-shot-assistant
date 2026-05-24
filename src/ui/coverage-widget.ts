import { computeBallCoverage } from "../physics/ghost-ball";

const SVG_NS = "http://www.w3.org/2000/svg";
const VIEWBOX_WIDTH = 132;
const BALL_DIAMETER = 44;
const OBJECT_CX = VIEWBOX_WIDTH / 2;
const BALL_CY = 40;
const BALL_R = BALL_DIAMETER / 2;

export type CoverageWidget = {
  update(cutAngle: number | null, direction?: number): void;
  dispose(): void;
};

export function createCoverageWidget(container: HTMLElement): CoverageWidget {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${VIEWBOX_WIDTH} 100`);
  svg.setAttribute("class", "coverage-widget__svg");
  svg.setAttribute("aria-hidden", "true");

  const ghostCircle = document.createElementNS(SVG_NS, "circle");
  ghostCircle.setAttribute("cx", String(OBJECT_CX));
  ghostCircle.setAttribute("cy", String(BALL_CY));
  ghostCircle.setAttribute("r", String(BALL_R));
  ghostCircle.setAttribute("fill", "rgba(255,255,255,0.3)");
  ghostCircle.setAttribute("stroke", "#fff");
  ghostCircle.setAttribute("stroke-width", "1.5");
  ghostCircle.setAttribute("stroke-dasharray", "3,2");
  ghostCircle.setAttribute("opacity", "0.85");

  const objectCircle = document.createElementNS(SVG_NS, "circle");
  objectCircle.setAttribute("cx", String(OBJECT_CX));
  objectCircle.setAttribute("cy", String(BALL_CY));
  objectCircle.setAttribute("r", String(BALL_R));
  objectCircle.setAttribute("fill", "#d62828");

  const labelText = document.createElementNS(SVG_NS, "text");
  labelText.setAttribute("x", String(OBJECT_CX));
  labelText.setAttribute("y", "85");
  labelText.setAttribute("text-anchor", "middle");
  labelText.setAttribute("class", "coverage-widget__label");
  labelText.setAttribute("fill", "currentColor");
  labelText.setAttribute("font-size", "12");

  svg.appendChild(objectCircle);
  svg.appendChild(ghostCircle);
  svg.appendChild(labelText);

  const placeholderEl = document.createElement("div");
  placeholderEl.className = "coverage-widget__placeholder";
  placeholderEl.textContent = "—";

  container.appendChild(svg);
  container.appendChild(placeholderEl);

  let disposed = false;

  function update(cutAngle: number | null, direction: number = 1): void {
    if (disposed) return;
    if (cutAngle === null || !Number.isFinite(cutAngle)) {
      svg.style.display = "none";
      placeholderEl.style.display = "";
      return;
    }
    const coverage = computeBallCoverage(cutAngle);
    const magnitude = BALL_DIAMETER * Math.max(0, Math.min(1, Math.sin(cutAngle)));
    const sign = direction >= 0 ? 1 : -1;
    ghostCircle.setAttribute("cx", String(OBJECT_CX + sign * magnitude));
    labelText.textContent = `${coverage.percent}% — ${coverage.label}`;
    svg.style.display = "";
    placeholderEl.style.display = "none";
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    svg.remove();
    placeholderEl.remove();
  }

  return { update, dispose };
}
