import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { loadStaff, routeTask, StaffValidationError, validateStaff } from "../src/index";

const REPO_STAFF_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../staff",
);

const TEMPLATE = `---
id: <rol-id>
naam: <naam>
versie: 0.0.0
status: placeholder
---

# Sjabloon

## Doel

## Grenzen
`;

const SCHEMA = JSON.stringify({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
});

const POSITIONS = {
  versie: "0.1.0",
  linies: [{ id: "doel", naam: "Doel" }, { id: "veld", naam: "Veld" }],
  posities: [
    { code: "GK", naam: "Doelman", linie: "doel" },
    { code: "ST", naam: "Spits", linie: "veld" },
  ],
};

const FORMATIONS = {
  versie: "0.1.0",
  formaties: [
    {
      code: "1-1",
      naam: "1-1",
      posten: [
        { id: "GK", positie: "GK", x: 50, y: 90 },
        { id: "ST", positie: "ST", x: 50, y: 10 },
      ],
    },
  ],
};

const VISION = {
  versie: "0.1.0",
  themas: [
    {
      id: "spel",
      titel: "Spel",
      vragen: [{ id: "zin", vraag: "In één zin?", type: "kort_antwoord" }],
    },
  ],
};

let root: string;

async function write(relativePath: string, content: string) {
  const file = path.join(root, relativePath);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}

async function writeRole(id: string, overrides: Partial<Record<string, string>> = {}) {
  await write(
    `${id}/rol.md`,
    overrides["rol.md"] ??
      `---\nid: ${id}\nnaam: Testrol\nversie: 0.1.0\nstatus: concept\n---\n\n# Testrol\n\n## Doel\n\nx\n\n## Grenzen\n\ny\n`,
  );
  await write(`${id}/instructies.md`, overrides["instructies.md"] ?? "# Instructies\n");
  await write(`${id}/output-schema.json`, overrides["output-schema.json"] ?? SCHEMA);
  for (const dir of ["referentie", "voorbeelden", "tests"]) {
    await mkdir(path.join(root, id, dir), { recursive: true });
  }
  // The role that checks quality (kwaliteit.json) needs that task.
  if (id === "test-role") {
    await write(`${id}/taken/kwaliteitscontrole/instructies.md`, "# Kwaliteit\n");
    await write(`${id}/taken/kwaliteitscontrole/output-schema.json`, SCHEMA);
    await mkdir(path.join(root, id, "taken/kwaliteitscontrole/voorbeelden"), { recursive: true });
  }
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "staff-"));
  await write("_gedeeld/rol-sjabloon.md", TEMPLATE);
  await write("_gedeeld/afspraken.md", "# Afspraken\n");
  await write("_gedeeld/posities.json", JSON.stringify(POSITIONS));
  await write("_gedeeld/formaties.json", JSON.stringify(FORMATIONS));
  await write("_gedeeld/visieprofiel.json", JSON.stringify(VISION));
  await write(
    "_gedeeld/clubdna.json",
    JSON.stringify({ versie: "1", themas: VISION.themas, leeftijdsdoelen: { titel: "Doelen", vragen: [{ id: "doelen", vraag: "Doelen", type: "tekst" }] } }),
  );
  await write(
    "_gedeeld/wedstrijddagen.json",
    JSON.stringify({ versie: "1", dagen: [{ code: "MD", naam: "MD", uitleg: "x", dagen_tot_wedstrijd: 0 }] }),
  );
  await write("_gedeeld/afspraken.md", "# Afspraken\n");
  await write("_gedeeld/visie-hoofdcoach.md", "# Visie\n");
  await write(
    "_gedeeld/periodisering.json",
    JSON.stringify({
      versie: "1",
      standaard_cyclus: 1,
      weektypes: [{ code: "normaal", naam: "N", belasting_pct: { min: 70, max: 75 }, km_zonder_wedstrijd: { min: 1, max: 2 }, uitleg: "x" }],
      cycli: [{ weken: 1, volgorde: ["normaal"] }],
      voor_start: { code: "voorbereiding", naam: "V", uitleg: "x" },
    }),
  );
  await write(
    "_gedeeld/testen.json",
    JSON.stringify({ versie: "1", testen: [{ code: "t", naam: "T", resultaat: "r", eenheid: "u", min: 1, max: 2, interval_weken: 8, uitleg: "x" }] }),
  );
  await write("_gedeeld/opdracht-systeem.md", "{{rol}}\n");
  await write("_gedeeld/opdracht-gebruiker.md", "{{weekinput}}\n");
  await write("_gedeeld/gesprek-systeem.md", "{{rol}}\n");
  await write("_gedeeld/gesprek-gebruiker.md", "{{vraag}}\n");
  await write("_gedeeld/samenwerking-systeem.md", "{{rol}}\n");
  await write("_gedeeld/samenwerking-gebruiker.md", "{{taak}}\n");
  await write("_gedeeld/staffkamer-systeem.md", "{{rol}}\n");
  await write("_gedeeld/staffkamer-gebruiker.md", "{{opdracht}}\n");
  await write("_gedeeld/antwoordformaat.md", "{{schema}}\n");
  await write("_gedeeld/antwoord-herstel.md", "{{fouten}}\n");
  await write(
    "_gedeeld/staffkamer.json",
    JSON.stringify({ versie: "1", beurten: [{ rol: "test-role", soort: "bijdrage" }, { rol: "test-role", soort: "overzicht" }] }),
  );
  await write("_gedeeld/taakroutering.json", JSON.stringify({ versie: "1", standaard: "test-role", rollen: [{ rol: "test-role", woorden: ["video"] }] }));
  await write(
    "_gedeeld/evaluatie.json",
    JSON.stringify({ versie: "1", beoordeling: { min: 1, max: 5, labels: {} }, aandachtspunten: [{ code: "intensiteit", naam: "Intensiteit" }] }),
  );
  await write("_gedeeld/kwaliteit-systeem.md", "{{criteria}}\n");
  await write("_gedeeld/kwaliteit-gebruiker.md", "{{voorstel}}\n");
  await write(
    "_gedeeld/kwaliteit.json",
    JSON.stringify({
      versie: "1",
      rol: "test-role",
      schaal: { min: 1, max: 5, labels: { "1": "Slecht", "5": "Goed" } },
      oordelen: [{ code: "goed", label: "Goed", vanaf: 4 }, { code: "aandacht", label: "Aandacht", vanaf: 1 }],
      criteria: [{ code: "opbouw", naam: "Opbouw", controle: "x" }],
    }),
  );
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("loadStaff", () => {
  it("loads shared files and roles", async () => {
    await writeRole("test-role");
    await write("test-role/referentie/bron.md", "# Bron\n");
    await write("test-role/referentie/sub/diep.md", "# Diep\n");
    await write("test-role/referentie/.gitkeep", "");

    const staff = await loadStaff(root);

    expect(staff.shared.map((f) => f.path)).toEqual([
      "_gedeeld/afspraken.md",
      "_gedeeld/antwoord-herstel.md",
      "_gedeeld/antwoordformaat.md",
      "_gedeeld/clubdna.json",
      "_gedeeld/evaluatie.json",
      "_gedeeld/formaties.json",
      "_gedeeld/gesprek-gebruiker.md",
      "_gedeeld/gesprek-systeem.md",
      "_gedeeld/kwaliteit-gebruiker.md",
      "_gedeeld/kwaliteit-systeem.md",
      "_gedeeld/kwaliteit.json",
      "_gedeeld/opdracht-gebruiker.md",
      "_gedeeld/opdracht-systeem.md",
      "_gedeeld/periodisering.json",
      "_gedeeld/posities.json",
      "_gedeeld/rol-sjabloon.md",
      "_gedeeld/samenwerking-gebruiker.md",
      "_gedeeld/samenwerking-systeem.md",
      "_gedeeld/staffkamer-gebruiker.md",
      "_gedeeld/staffkamer-systeem.md",
      "_gedeeld/staffkamer.json",
      "_gedeeld/taakroutering.json",
      "_gedeeld/testen.json",
      "_gedeeld/visie-hoofdcoach.md",
      "_gedeeld/visieprofiel.json",
      "_gedeeld/wedstrijddagen.json",
    ]);
    expect(staff.positions.posities.map((p) => p.code)).toEqual(["GK", "ST"]);
    expect(staff.formations.formaties[0]?.posten).toHaveLength(2);
    expect(staff.roles).toHaveLength(1);
    const role = staff.roles[0]!;
    expect(role.meta).toEqual({
      id: "test-role",
      naam: "Testrol",
      versie: "0.1.0",
      status: "concept",
    });
    expect(role.description).toContain("## Doel");
    expect(role.description).not.toContain("---");
    expect(role.outputSchema).toMatchObject({ type: "object" });
    expect(role.references.map((f) => f.path)).toEqual([
      "test-role/referentie/bron.md",
      "test-role/referentie/sub/diep.md",
    ]);
  });

  it("ignores folders starting with _ or .", async () => {
    await writeRole("test-role");
    await mkdir(path.join(root, ".hidden"));
    await mkdir(path.join(root, "_archief"));

    const staff = await loadStaff(root);
    expect(staff.roles.map((r) => r.id)).toEqual(["test-role"]);
  });

  it("throws StaffValidationError with all issues", async () => {
    await writeRole("test-role", { "output-schema.json": "{ niet json" });
    await expect(loadStaff(root)).rejects.toBeInstanceOf(StaffValidationError);
  });
});

describe("validateStaff", () => {
  it("reports missing files and folders", async () => {
    await mkdir(path.join(root, "empty-role"));
    const issues = await validateStaff(root);
    const paths = issues.map((i) => i.path);
    expect(paths).toContain("empty-role/rol.md");
    expect(paths).toContain("empty-role/instructies.md");
    expect(paths).toContain("empty-role/output-schema.json");
    expect(paths).toContain("empty-role/referentie");
  });

  it("reports sections from the template that are missing", async () => {
    await writeRole("test-role", {
      "rol.md": "---\nid: test-role\nnaam: X\nversie: 1.0.0\nstatus: actief\n---\n\n## Doel\n",
    });
    const issues = await validateStaff(root);
    expect(issues).toEqual([
      { path: "test-role/rol.md", message: 'verplichte sectie ontbreekt: "## Grenzen"' },
    ]);
  });

  it("reports frontmatter problems", async () => {
    await writeRole("test-role", {
      "rol.md": "---\nid: other-id\nnaam: X\nversie: 1.0.0\nstatus: klaar\n---\n\n## Doel\n\n## Grenzen\n",
    });
    const messages = (await validateStaff(root)).map((i) => i.message);
    expect(messages.some((m) => m.includes("verschilt van de mapnaam"))).toBe(true);
    expect(messages.some((m) => m.includes('ongeldige status "klaar"'))).toBe(true);
  });

  it("reports an invalid JSON Schema", async () => {
    await writeRole("test-role", { "output-schema.json": '{ "type": "geen-type" }' });
    const issues = await validateStaff(root);
    expect(issues[0]?.message).toMatch(/geen geldig JSON Schema/);
  });

  it("reports role ids that are not kebab-case", async () => {
    await writeRole("Tactisch_Coach");
    const issues = await validateStaff(root);
    expect(issues.some((i) => i.message.includes("kebab-case"))).toBe(true);
  });

  it("reports a missing role template", async () => {
    await rm(path.join(root, "_gedeeld/rol-sjabloon.md"));
    const issues = await validateStaff(root);
    expect(issues).toContainEqual({
      path: "_gedeeld/rol-sjabloon.md",
      message: "rolsjabloon ontbreekt",
    });
  });
});

describe("shared content", () => {
  it("reports a missing positions file", async () => {
    await rm(path.join(root, "_gedeeld/posities.json"));
    const issues = await validateStaff(root);
    expect(issues).toContainEqual({ path: "_gedeeld/posities.json", message: "bestand ontbreekt" });
  });

  it("reports positions that point to an unknown line and duplicate codes", async () => {
    await write(
      "_gedeeld/posities.json",
      JSON.stringify({
        ...POSITIONS,
        posities: [...POSITIONS.posities, { code: "GK", naam: "X", linie: "onbekend" }],
      }),
    );
    const messages = (await validateStaff(root)).map((i) => i.message);
    expect(messages).toContain('positie "GK" komt dubbel voor');
    expect(messages).toContain('positie "GK" verwijst naar onbekende linie "onbekend"');
  });

  it("reports formation slots with unknown positions, duplicate ids or bad coordinates", async () => {
    await write(
      "_gedeeld/formaties.json",
      JSON.stringify({
        versie: "0.1.0",
        formaties: [
          {
            code: "x",
            naam: "x",
            posten: [
              { id: "A", positie: "CB", x: 10, y: 10 },
              { id: "A", positie: "GK", x: 10, y: 10 },
            ],
          },
        ],
      }),
    );
    const messages = (await validateStaff(root)).map((i) => i.message);
    expect(messages).toContain('formatie "x": post "A" komt dubbel voor');
    expect(messages).toContain('formatie "x": post "A" verwijst naar onbekende positie "CB"');

    await write(
      "_gedeeld/formaties.json",
      JSON.stringify({
        versie: "0.1.0",
        formaties: [{ code: "x", naam: "x", posten: [{ id: "A", positie: "GK", x: 120, y: 0 }] }],
      }),
    );
    const issues = await validateStaff(root);
    expect(issues[0]?.path).toBe("_gedeeld/formaties.json");
    expect(issues[0]?.message).toMatch(/^formaties\.0\.posten\.0\.x:/);
  });
});

describe("periodization content", () => {
  it("reports cycles with unknown week types or the wrong length", async () => {
    await write(
      "_gedeeld/periodisering.json",
      JSON.stringify({
        versie: "1",
        standaard_cyclus: 2,
        weektypes: [{ code: "normaal", naam: "N", belasting_pct: { min: 70, max: 75 }, km_zonder_wedstrijd: { min: 1, max: 2 }, uitleg: "x" }],
        cycli: [{ weken: 2, volgorde: ["normaal", "zwaar", "normaal"] }],
        voor_start: { code: "voorbereiding", naam: "V", uitleg: "x" },
      }),
    );
    const messages = (await validateStaff(root)).map((i) => i.message);
    expect(messages).toContain("cyclus van 2 weken heeft 3 weken in de volgorde");
    expect(messages).toContain('cyclus van 2 weken: onbekend weektype "zwaar"');
  });
});

describe("prompt templates", () => {
  it("reports unknown placeholders", async () => {
    await writeRole("test-role");
    await write("_gedeeld/opdracht-gebruiker.md", "{{weekinput}} {{onbekend}}\n");
    const issues = await validateStaff(root);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toMatch(/onbekend invulveld \{\{onbekend\}\}/);
  });
});

describe("staff meeting plan", () => {
  it("needs exactly one overview, as the last turn", async () => {
    await writeRole("test-role");
    await write("_gedeeld/staffkamer.json", JSON.stringify({ versie: "1", beurten: [{ rol: "test-role", soort: "overzicht" }, { rol: "test-role", soort: "bijdrage" }] }));
    const issues = await validateStaff(root);
    expect(issues.map((i) => i.message).join(" ")).toMatch(/overzicht/);
  });

  it("accepts a single overview turn with the roles it brings together", async () => {
    await writeRole("test-role");
    await write("_gedeeld/staffkamer.json", JSON.stringify({ versie: "2", inbreng: ["test-role"], beurten: [{ rol: "test-role", soort: "overzicht" }] }));
    expect(await validateStaff(root)).toEqual([]);
  });
});

describe("repository /staff", () => {
  it("is valid and contains the seven roles", async () => {
    const staff = await loadStaff(REPO_STAFF_DIR);
    expect(staff.roles.map((r) => r.id)).toEqual([
      "assistant-coach",
      "coordinator",
      "physical-coach",
      "player-development",
      "tactical-coach",
      "team-manager",
      "video-analyst",
    ]);
    expect(staff.formations.formaties.length).toBeGreaterThan(0);
    expect(staff.vision.themas.length).toBeGreaterThan(0);
  });
});

describe("task routing", () => {
  const routing = {
    versie: "1",
    standaard: "coordinator",
    rollen: [
      { rol: "video-analyst", woorden: ["video", "analyse"] },
      { rol: "tactical-coach", woorden: ["vrije trap", "tegenstander"] },
      { rol: "player-development", woorden: ["individuele"] },
    ],
  };

  it("sends a task to the role with the most words", () => {
    expect(routeTask(routing, "Maak een individuele videoanalyse van #7")).toBe("video-analyst");
    expect(routeTask(routing, "Bekijk de vrije trappen van de tegenstander")).toBe("tactical-coach");
    expect(routeTask(routing, "Plan een individuele bespreking")).toBe("player-development");
  });

  it("uses the default role without a match", () => {
    expect(routeTask(routing, "Regel de koffie")).toBe("coordinator");
  });

  it("rejects routing to an unknown role", async () => {
    await writeRole("test-role");
    await write("_gedeeld/taakroutering.json", JSON.stringify({ versie: "1", standaard: "test-role", rollen: [{ rol: "andere-rol", woorden: ["x1"] }] }));
    await expect(loadStaff(root)).rejects.toThrow(/andere-rol/);
  });
});
