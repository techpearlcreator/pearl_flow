import { clipboard } from 'electron';

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Snapshots the user's current clipboard, writes `text`, runs `injectShortcut`,
 * waits briefly for the target app to process Paste, then restores the previous clipboard.
 */
export async function withClipboardPaste(
  text: string,
  injectShortcut: () => Promise<boolean> | boolean
): Promise<boolean> {
  let savedItems: Electron.ClipboardItem[] = [];
  let savedText = '';

  try {
    savedItems = await clipboard.read();
  } catch {
    try {
      savedText = await clipboard.readText();
    } catch {
      savedText = '';
    }
  }

  await clipboard.writeText(text);
  await delay(30);

  const injected = await injectShortcut();

  // Allow the foreground app time to read the clipboard on Ctrl+V / Cmd+V before restoring
  await delay(220);

  try {
    if (savedItems.length > 0) {
      await clipboard.write(savedItems);
    } else if (savedText) {
      await clipboard.writeText(savedText);
    } else {
      clipboard.clear();
    }
  } catch {
    if (savedText) {
      await clipboard.writeText(savedText).catch(() => undefined);
    }
  }

  return injected;
}
