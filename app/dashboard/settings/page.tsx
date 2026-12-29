"use client";

import { useEffect, useState } from "react";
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

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div className='mx-auto max-w-4xl space-y-8 p-6'>
      <div>
        <h1 className='text-2xl font-semibold text-foreground'>Settings</h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          Manage your preferences and account settings.
        </p>
      </div>

      <section className='space-y-4'>
        <div>
          <h2 className='text-lg font-semibold text-foreground'>Appearance</h2>
          <p className='text-sm text-muted-foreground'>
            Customize how Kaabe looks on your device.
          </p>
        </div>

        <div className='rounded-xl border border-border bg-card p-5'>
          <h3 className='font-medium text-card-foreground'>Theme</h3>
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
        </div>
      </section>
    </div>
  );
}
