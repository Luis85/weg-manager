import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { localOriginals } from "../../../../src/infrastructure/obsidian/notes/local-originals";

const fixtures: string[] = [];
const REFUSED = "The picked external original is no longer safe to move.";
const pathTools = { relative, isAbsolute, sep };
const make = async () => {
  const parent = await fs.mkdtemp(join(tmpdir(), "weg-local-original-"));
  fixtures.push(parent);
  const vault = join(parent, "vault");
  await fs.mkdir(vault);
  const local = localOriginals(vault, fs, pathTools);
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
    await expect(local.movable(path)).resolves.toBe(false);
    await fs.writeFile(path, Uint8Array.of(1, 2, 9));
    await expect(local.movable(path)).resolves.toBe(true);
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
      pathTools,
    );
    await expect(local.remove(path, reviewed)).rejects.toThrow(REFUSED);
    expect([...(await fs.readFile(path))]).toEqual([1]);
    expect([...(await fs.readFile(other))]).toEqual([1]);
  });

  it("keeps a larger changed original and passes a permission failure through to the caller", async () => {
    const { local, parent, vault } = await make();
    const path = join(parent, "outside.pdf");
    const original = Uint8Array.of(1, 2);
    await fs.writeFile(path, original);
    await expect(local.remove(path, Uint8Array.of(1))).rejects.toThrow(REFUSED);

    const denied = new Error("Permission denied");
    const protectedFiles = localOriginals(
      vault,
      {
        ...fs,
        unlink: () => Promise.reject(denied),
      },
      pathTools,
    );
    await expect(protectedFiles.remove(path, original)).rejects.toBe(denied);
    expect(await fs.readFile(path)).toEqual(Buffer.from(original));
  });

  it("rejects a directory and an outside path that resolves inside the vault", async () => {
    const { local, parent, vault } = await make();
    const path = join(parent, "outside.pdf");
    const inside = join(await fs.realpath(vault), "inside.pdf");
    const original = Uint8Array.of(1);
    await expect(local.movable(parent)).resolves.toBe(false);
    await expect(local.remove(parent, original)).rejects.toThrow(REFUSED);
    await fs.writeFile(path, original);
    const aliased = localOriginals(
      vault,
      {
        ...fs,
        realpath: (candidate) =>
          candidate === path ? Promise.resolve(inside) : fs.realpath(candidate),
      },
      pathTools,
    );
    await expect(aliased.movable(path)).resolves.toBe(false);
    await expect(aliased.remove(path, original)).rejects.toThrow(REFUSED);
    expect(await fs.readFile(path)).toEqual(Buffer.from(original));
  });

  it.each(["before", "after"] as const)(
    "keeps the original if it moved elsewhere %s reading its bytes",
    async (when) => {
      const { parent, vault } = await make();
      const path = join(parent, "outside.pdf");
      const renamed = join(parent, "renamed.pdf");
      const original = Uint8Array.of(1, 2);
      await fs.writeFile(path, original);
      const local = localOriginals(
        vault,
        {
          ...fs,
          readFile: async (target) => {
            if (when === "before") {
              await fs.rename(target, renamed);
              return fs.readFile(target);
            }
            const bytes = await fs.readFile(target);
            await fs.rename(target, renamed);
            return bytes;
          },
        },
        pathTools,
      );
      await expect(local.remove(path, original)).resolves.toBeUndefined();
      expect(await fs.readFile(renamed)).toEqual(Buffer.from(original));
    },
  );
});
