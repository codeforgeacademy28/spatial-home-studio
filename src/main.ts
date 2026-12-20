import "./styles.css";
import { validateHouse, type House } from "./model";
import { Studio } from "./viewer";
import { initUI } from "./ui";
import { initBlueprint } from "./blueprint-ui";

const HOUSE_KEY = "shs.house.v1";

/** A house built in the plan editor wins over the shipped sample. */
async function loadHouse(): Promise<House> {
  try {
    const saved = localStorage.getItem(HOUSE_KEY);
    if (saved) {
      const house = JSON.parse(saved) as House;
      if (validateHouse(house).length === 0) return house;
    }
  } catch {
    // Fall back to the sample house.
  }

  const response = await fetch("house.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`Could not load house.json (${response.status})`);
  const house = (await response.json()) as House;
  const issues = validateHouse(house);
  if (issues.length) throw new Error(`house.json is not valid: ${issues.slice(0, 3).join(" · ")}`);
  return house;
}

async function start(): Promise<void> {
  const message = document.getElementById("loader-msg");
  const loader = document.getElementById("loader");

  try {
    const house = await loadHouse();

    const stage = document.getElementById("stage");
    const labels = document.getElementById("labels");
    if (!stage || !labels) throw new Error("Page markup is incomplete");

    const studio = new Studio(stage, labels, {
      onSelectRoom: () => {},
      onWalk: () => {},
    });
    studio.load(house);
    const ui = initUI(studio, house);
    initBlueprint(studio, ui.refresh);
    (window as unknown as { studio: Studio }).studio = studio;

    if (!window.WebGL2RenderingContext) {
      throw new Error("This viewer needs WebGL 2.");
    }

    loader?.classList.add("done");
    setTimeout(() => loader?.remove(), 600);
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    console.error(error);
    if (message) message.textContent = text;
    loader?.classList.add("error");
  }
}

start();
