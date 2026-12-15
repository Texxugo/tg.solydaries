import { cn } from "@/lib/utils";

/**
 * Um atalho de teclado desenhado como tecla ("Ctrl K", "Enter", "Esc"). Solto
 * no meio da dica, o nome da tecla se lia como texto comum.
 */
export function Tecla({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "bg-background text-muted-foreground inline-flex h-[18px] items-center rounded-[4px] border px-1 font-sans text-[11px] leading-none font-medium",
        className,
      )}
      {...props}
    />
  );
}
