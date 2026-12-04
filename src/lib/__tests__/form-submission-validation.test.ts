import { describe, expect, it } from "vitest";
import {
  collectSyncedBlockIds,
  findFormBlockSchema,
  missingRequiredFields,
} from "@/lib/form-submission-validation";

describe("form submission validation", () => {
  it("finds a form block by id inside a TipTap document", () => {
    const doc = JSON.stringify({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Intro" }] },
        {
          type: "formBlock",
          attrs: {
            formId: "form-1",
            fields: [
              { id: "name", label: "Name", required: true },
              { id: "email", label: "Email", required: true },
            ],
          },
        },
      ],
    });

    expect(findFormBlockSchema([doc], "form-1")?.fields).toHaveLength(2);
  });

  it("reports required fields whose submitted value is empty", () => {
    const missing = missingRequiredFields(
      [
        { id: "name", label: "Full name", required: true },
        { id: "email", label: "Email", required: true },
        { id: "notes", label: "Notes", required: false },
      ],
      { name: "  ", email: "buyer@example.com" }
    );

    expect(missing).toEqual(["Full name"]);
  });
});

describe("collectSyncedBlockIds", () => {
  it("returns the top-level synced blocks a page embeds, deduped", () => {
    const tab = JSON.stringify({
      type: "doc",
      content: [
        { type: "syncedBlock", attrs: { syncedBlockId: "sb1" } },
        { type: "paragraph" },
        { type: "syncedBlock", attrs: { syncedBlockId: "sb1" } },
      ],
    });
    const other = JSON.stringify({ type: "doc", content: [{ type: "syncedBlock", attrs: { syncedBlockId: "sb2" } }] });
    expect(collectSyncedBlockIds([tab, other, "not json"]).sort()).toEqual(["sb1", "sb2"]);
  });

  it("ignores nested references (the renderer resolves top level only)", () => {
    const doc = JSON.stringify({
      type: "doc",
      content: [{ type: "columns", content: [{ type: "syncedBlock", attrs: { syncedBlockId: "deep" } }] }],
    });
    expect(collectSyncedBlockIds([doc])).toEqual([]);
  });
});
