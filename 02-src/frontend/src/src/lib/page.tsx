import { lazy, useState, type ComponentType } from "react";

type Module<P> = { default: ComponentType<P> };

const RELOADED = "diagnosticpro.reloaded";

/** True at most once a minute, so a file that never loads cannot loop. */
function mayReload() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED) || 0) < 60_000) return false;
    sessionStorage.setItem(RELOADED, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads part of the app. A dropped connection gets a second try. A file that is
 * still missing usually means a new version was released while the page was
 * open, so the page reloads itself once before showing an error.
 */
export async function load<T>(
  importer: () => Promise<T>,
  { wait = 1000, reload = () => window.location.reload() } = {}
): Promise<T> {
  try {
    return await importer();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  try {
    return await importer();
  } catch (error) {
    if (!mayReload()) throw error;
    reload();
    return new Promise(() => {}); // the old page stays up until the new one arrives
  }
}

/** A lazy page that shows at once, without its loading screen, after preload(). */
export function page<P extends object>(importer: () => Promise<Module<P>>) {
  let ready: ComponentType<P> | undefined;
  const preload = async () => {
    const module = await load(importer);
    ready = module.default;
    return module;
  };
  const Lazy = lazy(preload) as unknown as ComponentType<P>;
  const Page = (props: P) => {
    // Chosen once: switching later would remount the page and lose its state.
    const [Shown] = useState<ComponentType<P>>(() => ready ?? Lazy);
    return <Shown {...props} />;
  };
  return Object.assign(Page, { preload });
}
