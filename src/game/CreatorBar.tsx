import { Copy, Mail } from "lucide-react";
import { toast } from "sonner";

const email = "xalorforge@gmail.com";

export function CreatorBar({ online }: { online: boolean }) {
  return (
    <aside className="rounded-xl border border-cyan-300/25 bg-[#0b0920]/90 px-2.5 max-[350px]:px-1.5 pt-2 text-xs shadow-sm">
      <div className="flex items-center justify-between gap-1">
        <span className="font-semibold max-[360px]:text-[11px]">
          Criado por <strong className="text-cyan-300">Levi</strong> — Criador Original
        </span>
        <span role="status" className={online ? "text-emerald-300" : "text-orange-300"}>
          ● {online ? "Online" : "Offline"}
        </span>
      </div>
      <div className="flex items-center justify-between gap-1 text-[11px] max-[350px]:text-[10px] min-[390px]:text-xs">
        <a
          className="flex min-h-10 items-center gap-1 hover:text-cyan-300"
          href="https://www.tiktok.com/@fmt.levi00"
          target="_blank"
          rel="noopener noreferrer"
        >
          <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-label="TikTok">
            <path d="M14 2h4a5 5 0 0 0 5 5v4a9 9 0 0 1-5-1.52V16a7.5 7.5 0 1 1-9-7.35v4.17A3.5 3.5 0 1 0 14 16Z" />
          </svg>
          @fmt.levi00
        </a>
        <a
          className="flex min-h-10 items-center gap-1 text-cyan-200"
          title="Feedback, suporte e denúncias"
          href="mailto:xalorforge@gmail.com?subject=Feedback%20ou%20Den%C3%BAncia%20-%20CYBER%20RAILS"
        >
          <Mail className="size-4 max-[350px]:hidden" />
          <span className="flex flex-col">
            <span className="font-semibold">Feedback / Denúncias</span>
            {email}
          </span>
        </a>
        <button
          type="button"
          className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/10 active:scale-95"
          aria-label="Copiar e-mail de suporte"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(email);
              toast.success("E-mail copiado!");
            } catch {
              window.prompt("Copie o e-mail de suporte", email);
            }
          }}
        >
          <Copy className="size-4" />
        </button>
      </div>
    </aside>
  );
}
