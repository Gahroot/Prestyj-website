"use client";

import Link from "next/link";
import { useState, type ReactElement } from "react";
import { ChevronDown, Menu } from "lucide-react";

import { Wordmark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ctaDataProps } from "@/lib/attribution/cta";
import { isNavGroup, navLinks, primaryCta, secondaryCta, type NavGroup } from "@/lib/nav-data";
import { cn } from "@/lib/utils";

export function NavDropdown({
  group,
  triggerClassName,
}: {
  group: NavGroup;
  triggerClassName: string;
}): ReactElement {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" className={cn(triggerClassName, "cursor-pointer")}>
          {group.label}
          <ChevronDown aria-hidden="true" className="size-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={12}
        className={cn(
          "editorial-theme border-foreground grid gap-0 rounded-none p-2 shadow-none motion-reduce:animate-none",
          group.items.length > 6
            ? "w-[min(40rem,calc(100vw-2rem))] grid-cols-2"
            : "w-[min(22rem,calc(100vw-2rem))]",
        )}
      >
        {group.items.map((item) => (
          <DropdownMenuItem key={item.href} asChild className="rounded-none p-3">
            <Link href={item.href} className="block">
              <span className="block text-sm font-semibold">{item.label}</span>
              <span className="text-muted-foreground mt-1 block text-sm leading-5">
                {item.description}
              </span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NavbarMobile(): ReactElement {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild className="lg:hidden">
        <Button variant="ghost" size="icon" className="size-12">
          <Menu aria-hidden="true" className="size-6" />
          <span className="sr-only">Open menu</span>
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="editorial-theme on-black w-full gap-0 overflow-y-auto p-6 motion-reduce:animate-none sm:max-w-md"
      >
        <SheetHeader className="p-0 pr-12">
          <SheetTitle>
            <Wordmark className="h-12 w-auto" />
            <span className="sr-only">Prestyj menu</span>
          </SheetTitle>
          <SheetDescription className="sr-only">Pages on this site</SheetDescription>
        </SheetHeader>
        <div className="mt-6 grid gap-3">
          <Button asChild className="min-h-12 w-full text-base">
            <Link href={primaryCta.href} onClick={close} {...ctaDataProps("nav-mobile")}>
              {primaryCta.label}
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className="border-foreground min-h-12 w-full text-base shadow-none"
          >
            <Link href={secondaryCta.href} onClick={close}>
              {secondaryCta.label}
            </Link>
          </Button>
        </div>
        <nav aria-label="Mobile" className="mt-6">
          {navLinks.map((link) =>
            isNavGroup(link) ? (
              <div key={link.label} className="border-t py-4">
                <h2 className="text-muted-foreground text-sm font-medium">{link.label}</h2>
                <ul className="mt-1">
                  {link.items.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={close}
                        className="flex min-h-11 items-center text-base hover:underline"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <Link
                key={link.href}
                href={link.href}
                onClick={close}
                className="flex min-h-12 items-center border-t text-base font-semibold hover:underline"
              >
                {link.label}
              </Link>
            ),
          )}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
