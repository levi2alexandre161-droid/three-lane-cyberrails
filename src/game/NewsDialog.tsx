import { Content } from "@radix-ui/react-dialog";
import { ArrowLeftRight, CirclePlus, Megaphone, Wrench, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { changelog } from "@/data/changelog";

const sections = [
  { key: "added", title: "O que chegou", icon: CirclePlus, color: "text-cyan-300" },
  { key: "fixed", title: "O que foi corrigido", icon: Wrench, color: "text-amber-300" },
  {
    key: "changed",
    title: "O que saiu / Mudanças",
    icon: ArrowLeftRight,
    color: "text-orange-300",
  },
] as const;

export function NewsDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="secondary"
          className="col-span-2 h-11 transition-transform active:scale-95 min-[360px]:col-span-1"
        >
          <Megaphone className="text-cyan-300" /> Novidades
        </Button>
      </DialogTrigger>
      <DialogPortal>
        <DialogOverlay />
        <Content
          aria-describedby={undefined}
          onKeyDown={(event) => event.stopPropagation()}
          className="clean-game fixed left-1/2 top-1/2 z-50 flex max-h-[88dvh] w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-azure/40 bg-background shadow-xl motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95"
        >
          <header className="flex shrink-0 items-center justify-between border-b border-white/10 bg-muted/40 py-2 pl-5 pr-2">
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <Megaphone className="size-5 text-cyan-300" /> Novidades
            </DialogTitle>
            <DialogClose asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-11 rounded-xl transition-transform active:scale-95"
                aria-label="Fechar"
              >
                <X className="size-5!" />
              </Button>
            </DialogClose>
          </header>
          <div
            tabIndex={0}
            role="region"
            aria-label="Notas da atualização"
            className="min-h-0 divide-y divide-white/10 overflow-y-auto overscroll-contain touch-pan-y px-5 motion-safe:scroll-smooth focus-visible:outline-offset-[-2px]"
          >
            {changelog.map((entry, index) => (
              <article key={entry.title} className="space-y-4 py-5">
                <div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    {index === 0 && (
                      <span className="rounded-full border border-cyan-300/30 bg-cyan-300/10 px-2 py-1 text-[10px] font-bold tracking-wider text-cyan-300">
                        MAIS RECENTE
                      </span>
                    )}
                    {entry.date}
                  </div>
                  <h3 className="mt-2 text-lg font-bold">{entry.title}</h3>
                </div>
                {sections.map(({ key, title, icon: Icon, color }) => (
                  <section key={key}>
                    <h4 className={`flex items-center gap-2 text-sm font-semibold ${color}`}>
                      <Icon className="size-4" /> {title}
                    </h4>
                    <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-foreground/90 marker:text-muted-foreground">
                      {entry[key].map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </section>
                ))}
              </article>
            ))}
          </div>
        </Content>
      </DialogPortal>
    </Dialog>
  );
}
