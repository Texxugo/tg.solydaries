import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { Toaster } from "@/components/ui/sonner";
import { ProvedorTema } from "@/features/tema/components/provedor-tema";

import "./globals.css";

// Inter variavel: um arquivo so cobre os pesos 400, 500 e 600 que o portal usa.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Portal TG",
    template: "%s | Portal TG",
  },
  description: "Portal TG",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // `suppressHydrationWarning` so no <html>: o script do `next-themes` poe a
  // classe `dark` antes da hidratacao, e o React acusaria a diferenca com o HTML
  // do servidor, que nao sabe o tema. Vale para este elemento, e nao para os filhos.
  return (
    <html lang="pt-BR" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <ProvedorTema>
          {children}
          {/* Embaixo e no centro: a direita, o aviso cobria o rodape dos paineis
              laterais (o "Gravar" do dia), e a esquerda, o menu. */}
          <Toaster position="bottom-center" />
        </ProvedorTema>
      </body>
    </html>
  );
}
