import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { localOriginals } from "../../../../src/infrastructure/obsidian/notes/local-originals";

const fixtures: string[] = [];
const REFUSED = "The picked external original is no longer safe to move.";
const make = async () => {
  const parent = await fs.mkdtemp(join(tmpdir(), "weg-local-original-"));
  fixtures.push(parent);
  const vault = join(parent, "vault");
  await fs.mkdir(vault);
  const local = localOriginals(vault, fs, { relative, isAbsolute, sep });
  return { local, parent, vault };
};

afterEach(async () => {
  await Promise.all(
    fixtures.splice(0).map((parent) => fs.rm(parent, { recursive: true, force: true })),
  );
});

describe("moving picked originals", () => {
  it("only removes matching bytes and treats a missing outside original as already moved", async () => {
    const { local, parent } = await make();
    const path = join(parent, "outside.pdf");
    const reviewed = Uint8Array.of(1, 2, 3);
    await fs.writeFile(path, Uint8Array.of(1, 2, 9));
    await expect(local.remove(path, reviewed)).rejects.toThrow(REFUSED);
    expect([...(await fs.readFile(path))]).toEqual([1, 2, 9]);
    await fs.writeFile(path, reviewed);
    await expect(local.remove(path, reviewed)).resolves.toBeUndefined();
    await expect(local.remove(path, reviewed)).resolves.toBeUndefined();
    await expect(fs.stat(path)).rejects.toHaveProperty("code", "ENOENT");
  });

  it("does not offer or remove a vault file as an external original", async () => {
    const { local, vault } = await make();
    const path = join(vault, "inside.pdf");
    const reviewed = Uint8Array.of(2);
    await fs.writeFile(path, reviewed);
    await expect(local.movable(path)).resolves.toBe(false);
    await expect(local.remove(path, reviewed)).rejects.toThrow(REFUSED);
    expect([...(await fs.readFile(path))]).toEqual([2]);
  });

  it("retains a file replaced between the identity check and the byte check", async () => {
    const { parent, vault } = await make();
    const path = join(parent, "outside.pdf");
    const other = join(parent, "original-before-replacement.pdf");
    const reviewed = Uint8Array.of(1);
    await fs.writeFile(path, reviewed);
    const local = localOriginals(
      vault,
      {
        ...fs,
        readFile: async (target: string) => {
          await fs.rename(target, other);
          await fs.writeFile(target, reviewed);
          return fs.readFile(target);
        },
      },
      { relative, isAbsolute, sep },
    );
    await expect(local.remove(path, reviewed)).rejects.toThrow(REFUSED);
    expect([...(await fs.readFile(path))]).toEqual([1]);
    expect([...(await fs.readFile(other))]).toEqual([1]);
  });
});
