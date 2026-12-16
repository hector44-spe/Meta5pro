import { afterEach, expect, it, vi } from "vitest";
import ViewportMetrics from "../components/ViewportMetrics";

let cleanup: () => void;
vi.mock("react", () => ({ useEffect: (effect: () => () => void) => { cleanup = effect(); } }));

afterEach(() => {
  cleanup?.();
  vi.unstubAllGlobals();
});

function mount(inDialog: boolean) {
  const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0 });
  const win = Object.assign(new EventTarget(), {
    innerHeight: 800, innerWidth: 390, visualViewport: viewport, scrollY: 420, scrollTo: vi.fn(),
  });
  const pane = {
    contains: () => true, scrollTop: 100, scrollHeight: 900, clientHeight: 360,
    querySelector: () => null, getBoundingClientRect: () => ({ top: 10, bottom: 370 }),
  };
  class Input {
    parentElement = pane;
    closest = () => inDialog ? pane : null;
    getBoundingClientRect = () => ({ top: 410, bottom: 450, height: 40 });
  }
  const doc = Object.assign(new EventTarget(), {
    activeElement: new Input() as Input | null,
    documentElement: { style: { setProperty: vi.fn() }, dataset: {} },
  });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  for (const key of ["HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLElement"]) vi.stubGlobal(key, Input);
  vi.stubGlobal("getComputedStyle", () => ({ overflowY: "auto" }));
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => { fn(); return 1; });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  ViewportMetrics();
  viewport.height = 400;
  viewport.dispatchEvent(new Event("resize"));
  return { viewport, win, doc, pane };
}

it("keeps the page position when a mobile keyboard opens and closes", () => {
  const { viewport, win, doc, pane } = mount(false);
  doc.dispatchEvent(new Event("focusin"));
  doc.activeElement = null;
  doc.dispatchEvent(new Event("focusout"));
  viewport.height = 800;
  viewport.dispatchEvent(new Event("resize"));
  expect(win.scrollTo).not.toHaveBeenCalled();
  expect(pane.scrollTop).toBe(100);
});

it("reveals clipped fields inside the dialog and respects subsequent manual scrolling", () => {
  const { viewport, win, pane } = mount(true);
  expect(pane.scrollTop).toBe(192);
  pane.scrollTop = 60;
  viewport.dispatchEvent(new Event("scroll"));
  win.dispatchEvent(new Event("scroll"));
  expect(pane.scrollTop).toBe(60);
  expect(win.scrollTo).not.toHaveBeenCalled();
});

it("keeps keyboard mode during Safari panning without double counting the offset", () => {
  const { viewport, win, doc } = mount(true);
  viewport.offsetTop = 350;
  viewport.dispatchEvent(new Event("scroll"));
  expect(doc.documentElement.dataset).toMatchObject({ keyboardOpen: "true" });
  expect(doc.documentElement.style.setProperty).toHaveBeenCalledWith("--app-keyboard-inset", "50px");
  win.innerWidth = 844;
  win.innerHeight = viewport.height = 390;
  viewport.offsetTop = 0;
  win.dispatchEvent(new Event("resize"));
  expect(doc.documentElement.dataset).toMatchObject({ keyboardOpen: "false" });
  expect(win.scrollTo).not.toHaveBeenCalled();
});

it("brings an offscreen tall editor into the dialog without moving the page", () => {
  const { doc, pane, win } = mount(true);
  pane.scrollTop = 0;
  doc.activeElement!.getBoundingClientRect = () => ({ top: 410, bottom: 810, height: 400 });
  doc.dispatchEvent(new Event("focusin"));
  expect(pane.scrollTop).toBe(392);
  doc.activeElement!.getBoundingClientRect = () => ({ top: -20, bottom: 380, height: 400 });
  doc.dispatchEvent(new Event("focusin"));
  expect(pane.scrollTop).toBe(392);
  expect(win.scrollTo).not.toHaveBeenCalled();
});
