import { POCKET_POSITIONS } from "./physics/constants";
import { simulateShot } from "./physics/trajectory";
import {
  computeReachableEndpoints,
  solveInverseShot,
  type SolveHandle,
} from "./solver/inverse-solver";
import { computeReachableZone } from "./solver/reachability";
import { solveBankCandidate, solveDefaultShot } from "./solver/shot-solver";
import { BALL_RADIUS } from "./physics/constants";
import type { AppMode, AppState, Scene, Vec2, Viewport } from "./types";
import { computeViewport, drawScene, type BankOverlay } from "./ui/canvas-renderer";
import { attachControls } from "./ui/controls";
import { attachHandlers } from "./ui/input-handler";
import { attachSceneLoader, loadScenes, type TestScene } from "./ui/scene-loader";

function makeDefaultScene(): Scene {
  return {
    cueBall: { pos: { x: 0.6, y: 0.6 }, radius: BALL_RADIUS },
    objectBall: { pos: { x: 1.5, y: 0.7 }, radius: BALL_RADIUS },
    selectedPocket: null,
    targetPoint: null,
  };
}

function resizeCanvas(canvas: HTMLCanvasElement): Viewport {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const cssW = rect.width;
  const cssH = rect.height;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return computeViewport(cssW, cssH);
}

function bootstrap(): void {
  const canvas = document.getElementById("table");
  const sidebar = document.getElementById("sidebar");
  const spinner = document.getElementById("solver-spinner");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("#table canvas not found");
  }
  if (!(sidebar instanceof HTMLElement)) {
    throw new Error("#sidebar not found");
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d context unavailable");

  // Split sidebar into a scene-loader region (top) and a controls region (bottom)
  // so each module owns its own subtree without fighting over innerHTML.
  sidebar.innerHTML = "";
  const sceneLoaderEl = document.createElement("div");
  const controlsEl = document.createElement("div");
  sidebar.appendChild(sceneLoaderEl);
  sidebar.appendChild(controlsEl);

  const state: AppState = {
    scene: makeDefaultScene(),
    shot: null,
    mode: "forward",
    reachableZone: null,
    inverseEndpoint: null,
    inverseDistanceM: null,
    inverseUnreachable: false,
    solving: false,
    useBank: false,
    bankContact: null,
  };
  let viewport = resizeCanvas(canvas);
  let dirty = true;
  let cueTraj: Vec2[] = [];
  let objectTraj: Vec2[] = [];
  let lastForwardPocket: number | null = null;
  let inFlightSolve: SolveHandle<unknown> | null = null;

  const markDirty = () => {
    dirty = true;
  };

  function showSpinner(visible: boolean): void {
    state.solving = visible;
    if (spinner) spinner.classList.toggle("visible", visible);
    controls.setSolving(visible);
  }

  function cancelInFlight(): void {
    if (inFlightSolve) {
      inFlightSolve.cancel();
      inFlightSolve = null;
    }
  }

  function clearInverseShotState(): void {
    state.shot = null;
    state.scene.targetPoint = null;
    state.inverseEndpoint = null;
    state.inverseDistanceM = null;
    state.inverseUnreachable = false;
    state.bankContact = null;
    cueTraj = [];
    objectTraj = [];
  }

  function runForward(): void {
    const pocket = state.scene.selectedPocket;
    state.reachableZone = null;
    state.inverseEndpoint = null;
    state.inverseDistanceM = null;
    state.inverseUnreachable = false;
    if (pocket === null) {
      state.scene.targetPoint = null;
      state.bankContact = null;
      state.shot = null;
      cueTraj = [];
      objectTraj = [];
      lastForwardPocket = null;
      controls.refresh();
      markDirty();
      return;
    }

    // Pick aim target based on bank mode. Setting scene.targetPoint = virtualPocket
    // lets the existing trajectory simulator produce the bank via cushion reflection
    // without changing simulateShot itself.
    let bank = state.useBank ? solveBankCandidate(state.scene, pocket) : null;
    state.bankContact = bank ? cloneVec(bank.cushionContact) : null;
    state.scene.targetPoint = bank
      ? cloneVec(bank.virtualPocket)
      : cloneVec(POCKET_POSITIONS[pocket]!);

    const pocketChanged = pocket !== lastForwardPocket;
    if (state.shot === null || pocketChanged || state.useBank) {
      state.shot = solveDefaultShot(state.scene, pocket, state.useBank);
      lastForwardPocket = pocket;
    }
    if (state.shot) {
      const result = simulateShot(state.scene, state.shot);
      cueTraj = result.cueTraj;
      objectTraj = result.objectTraj;
    } else {
      cueTraj = [];
      objectTraj = [];
    }
    controls.refresh();
    markDirty();
  }

  function startReachabilityPrecompute(): void {
    cancelInFlight();
    state.reachableZone = null;
    const pocket = state.scene.selectedPocket;
    if (pocket === null) {
      clearInverseShotState();
      controls.refresh();
      markDirty();
      return;
    }
    state.bankContact = state.useBank
      ? (() => {
          const bank = solveBankCandidate(state.scene, pocket);
          return bank ? cloneVec(bank.cushionContact) : null;
        })()
      : null;
    showSpinner(true);
    controls.refresh();
    markDirty();
    const handle = computeReachableEndpoints(state.scene, pocket, {
      useBank: state.useBank,
    });
    inFlightSolve = handle;
    handle.promise.then((endpoints) => {
      if (inFlightSolve !== handle) return;
      inFlightSolve = null;
      showSpinner(false);
      if (endpoints && endpoints.length >= 3) {
        state.reachableZone = computeReachableZone(endpoints);
      } else {
        state.reachableZone = null;
      }
      controls.refresh();
      markDirty();
    });
  }

  function runInverseSolve(E: Vec2): void {
    const pocket = state.scene.selectedPocket;
    if (pocket === null) return;
    cancelInFlight();
    state.scene.targetPoint = cloneVec(E);
    state.inverseEndpoint = null;
    state.inverseDistanceM = null;
    state.inverseUnreachable = false;
    const bank = state.useBank ? solveBankCandidate(state.scene, pocket) : null;
    state.bankContact = bank ? cloneVec(bank.cushionContact) : null;
    showSpinner(true);
    controls.refresh();
    markDirty();
    const handle = solveInverseShot(state.scene, pocket, E, {
      useBank: state.useBank,
    });
    inFlightSolve = handle;
    handle.promise.then((result) => {
      if (inFlightSolve !== handle) return;
      inFlightSolve = null;
      showSpinner(false);
      if (!result) {
        clearInverseShotState();
        state.reachableZone = null;
        controls.refresh();
        markDirty();
        return;
      }
      state.reachableZone = computeReachableZone(result.gridEndpoints);
      state.shot = result.shot;
      state.inverseEndpoint = result.actualEndpoint;
      state.inverseDistanceM = result.distanceM;
      state.inverseUnreachable = result.unreachable;
      // Simulate with the same aim the solver used (pocket or bank virtualPocket),
      // not the click target E, so the rendered trajectory matches the solved shot.
      const aim = bank
        ? cloneVec(bank.virtualPocket)
        : cloneVec(POCKET_POSITIONS[pocket]!);
      const aimedScene: Scene = { ...state.scene, targetPoint: aim };
      const sim = simulateShot(aimedScene, result.shot);
      cueTraj = sim.cueTraj;
      objectTraj = sim.objectTraj;
      controls.refresh();
      markDirty();
    });
  }

  function applyForward(): void {
    cancelInFlight();
    showSpinner(false);
    runForward();
  }

  function applyInverse(): void {
    clearInverseShotState();
    if (state.scene.targetPoint) {
      runInverseSolve(state.scene.targetPoint);
    } else {
      startReachabilityPrecompute();
    }
  }

  function setMode(mode: AppMode): void {
    if (mode === state.mode) return;
    state.mode = mode;
    if (mode === "forward") {
      applyForward();
    } else {
      applyInverse();
    }
  }

  const controls = attachControls(controlsEl, state, {
    onShotChange: () => {
      if (state.mode !== "forward") return;
      if (state.scene.selectedPocket !== null && state.shot) {
        const result = simulateShot(state.scene, state.shot);
        cueTraj = result.cueTraj;
        objectTraj = result.objectTraj;
      }
      markDirty();
    },
    onModeChange: setMode,
    onBankToggle: (useBank: boolean) => {
      if (state.useBank === useBank) return;
      state.useBank = useBank;
      // Force re-solve so shot.angle, target aim, and bank visuals refresh.
      state.shot = null;
      lastForwardPocket = null;
      if (state.mode === "forward") {
        runForward();
      } else {
        clearInverseShotState();
        startReachabilityPrecompute();
      }
    },
  });

  function onSceneChange(): void {
    if (state.mode === "forward") {
      runForward();
    } else {
      // Ball drag or pocket toggle in inverse mode: drop the last target and recompute the zone.
      clearInverseShotState();
      startReachabilityPrecompute();
    }
  }

  window.addEventListener("resize", () => {
    viewport = resizeCanvas(canvas);
    markDirty();
  });

  attachHandlers(canvas, state.scene, {
    getViewport: () => viewport,
    getMode: () => state.mode,
    onSceneChange,
    onInverseTarget: (E) => runInverseSolve(E),
  });

  runForward();

  // Async scene loader mount — fetch fires off without blocking initial render.
  loadScenes()
    .then((scenes) => {
      attachSceneLoader(sceneLoaderEl, scenes, (scene) => loadScene(scene));
    })
    .catch((err) => {
      console.warn("Scene loader unavailable:", err);
    });

  function loadScene(scene: TestScene): void {
    cancelInFlight();
    showSpinner(false);
    state.scene.cueBall.pos = cloneVec(scene.cue);
    state.scene.objectBall.pos = cloneVec(scene.object);
    state.scene.selectedPocket = scene.pocket;
    state.useBank = scene.useBank ?? false;
    state.shot = null;
    lastForwardPocket = null;
    cueTraj = [];
    objectTraj = [];
    state.reachableZone = null;
    state.inverseEndpoint = null;
    state.inverseDistanceM = null;
    state.inverseUnreachable = false;
    state.bankContact = null;

    if (scene.mode === "inverse") {
      state.mode = "inverse";
      state.scene.targetPoint = scene.target ? cloneVec(scene.target) : null;
      if (state.scene.targetPoint) {
        runInverseSolve(state.scene.targetPoint);
      } else {
        startReachabilityPrecompute();
      }
    } else {
      state.mode = "forward";
      state.scene.targetPoint = null;
      runForward();
    }
    controls.refresh();
    markDirty();
  }

  const loop = () => {
    if (dirty) {
      const inverse = state.mode === "inverse"
        ? {
            zone: state.reachableZone,
            targetPoint: state.scene.targetPoint,
            actualEndpoint: state.inverseEndpoint,
            showArrow: state.inverseUnreachable,
          }
        : undefined;
      const bank: BankOverlay | null = state.useBank && state.bankContact
        ? { contact: state.bankContact, virtualPocket: state.scene.targetPoint }
        : null;
      drawScene(ctx, state.scene, viewport, state.shot, cueTraj, objectTraj, inverse, bank);
      dirty = false;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function cloneVec(v: Vec2): Vec2 {
  return { x: v.x, y: v.y };
}

bootstrap();
