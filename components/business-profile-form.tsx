"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { updateBusinessProfile } from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Loader2, Save } from "lucide-react";

type BusinessProfileFormProps = {
  business: {
    name: string;
    description: string | null;
    phone: string | null;
    email: string | null;
  };
};

export function BusinessProfileForm({ business }: BusinessProfileFormProps) {
  const [name, setName] = useState(business.name);
  const [description, setDescription] = useState(business.description ?? "");
  const [phone, setPhone] = useState(business.phone ?? "");
  const [email, setEmail] = useState(business.email ?? "");

  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    startTransition(async () => {
      try {
        await updateBusinessProfile({
          name,
          description,
          phone,
          email,
        });

        toast.success("Business profile updated successfully.");
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not update business profile.",
        );
      }
    });
  }

  return (
    <section className='rounded-xl border border-border bg-card p-6'>
      <div className='mb-6'>
        <h2 className='text-lg font-semibold text-foreground'>
          Business Profile
        </h2>
        <p className='mt-1 text-sm text-muted-foreground'>
          Update the information your AI assistant uses to represent your
          business.
        </p>
      </div>

      <form onSubmit={handleSubmit} className='space-y-5'>
        <div className='space-y-2 text-foreground'>
          <Label htmlFor='business-name'>Business name</Label>
          <Input
            id='business-name'
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder='Your business name'
            required
            maxLength={120}
            disabled={isPending}
          />
        </div>

        <div className='space-y-2 text-foreground'>
          <Label htmlFor='business-description'>Description</Label>
          <Textarea
            id='business-description'
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder='Describe your business, products, or services...'
            rows={4}
            maxLength={2000}
            disabled={isPending}
          />
          <p className='text-xs text-muted-foreground'>
            This information helps Kaabe understand your business.
          </p>
        </div>

        <div className='grid gap-5 sm:grid-cols-2'>
          <div className='space-y-2 text-foreground'>
            <Label htmlFor='business-phone'>Phone number</Label>
            <Input
              id='business-phone'
              type='tel'
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder='+252...'
              maxLength={30}
              disabled={isPending}
            />
          </div>

          <div className='space-y-2 text-foreground'>
            <Label htmlFor='business-email'>Business email</Label>
            <Input
              id='business-email'
              type='email'
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder='business@example.com'
              maxLength={254}
              disabled={isPending}
            />
          </div>
        </div>

        <div className='flex justify-end border-t border-border pt-5'>
          <Button type='submit' disabled={isPending || !name.trim()}>
            {isPending ? (
              <Loader2 className='mr-2 size-4 animate-spin' />
            ) : (
              <Save className='mr-2 size-4' />
            )}
            {isPending ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </form>
    </section>
  );
}
