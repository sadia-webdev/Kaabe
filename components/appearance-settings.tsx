"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";

const themes = [
  {
    value: "light",
    label: "Light",
    description: "Use the light appearance.",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Dark",
    description: "Use the dark appearance.",
    icon: Moon,
  },
  {
    value: "system",
    label: "System",
    description: "Follow your device's appearance.",
    icon: Monitor,
  },
] as const;

const subscribeToMount = () => () => {};
const getMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribeToMount,
    getMountedSnapshot,
    getServerMountedSnapshot,
  );

  return (
    <section className='rounded-xl border border-border bg-card p-6'>
      <div className='mb-6'>
        <h2 className='text-lg font-semibold text-foreground'>Appearance</h2>
        <p className='mt-1 text-sm text-muted-foreground'>
          Customize how Kaabe looks on your device.
        </p>
      </div>

      <h3 className='mb-1 font-medium text-foreground'>Theme</h3>
      <p className='mb-5 text-sm text-muted-foreground'>
        Select your preferred theme.
      </p>

      <div className='grid gap-3 sm:grid-cols-3'>
        {themes.map((item) => {
          const Icon = item.icon;
          const selected = mounted && theme === item.value;

          return (
            <button
              key={item.value}
              type='button'
              onClick={() => setTheme(item.value)}
              aria-pressed={selected}
              className={`rounded-lg border p-4 text-left transition-colors ${
                selected
                  ? "border-primary bg-primary/5"
                  : "border-border hover:bg-muted"
              }`}
            >
              <div className='mb-3 flex items-center justify-between'>
                <Icon className='size-5 text-foreground' />
                {selected && (
                  <span className='text-xs font-medium text-primary'>
                    Selected
                  </span>
                )}
              </div>

              <p className='font-medium text-foreground'>{item.label}</p>
              <p className='mt-1 text-xs text-muted-foreground'>
                {item.description}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
