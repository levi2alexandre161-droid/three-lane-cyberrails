import { Copy, Mail } from "lucide-react";
import { toast } from "sonner";

const email = "xalorforge@gmail.com";

export function CreatorBar() {
  return (
    <>
      <a
        className="social-link"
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
        className="social-link"
        title="Feedback, suporte e denúncias"
        href="mailto:xalorforge@gmail.com?subject=Feedback%20ou%20Den%C3%BAncia%20-%20CYBER%20RAILS"
      >
        <Mail className="size-4" />
        Suporte
        <span className="sr-only">
          Feedback e denúncias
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
        <Copy className="size-4" /> Copiar e-mail
      </button>
    </>
  );
}
