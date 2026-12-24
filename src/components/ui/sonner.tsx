import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="system"
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--sign)",
          "--normal-text": "var(--sign-foreground)",
          "--normal-border": "var(--sign-line)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          // Quire: toasts in the world's face and enamel palette, not a stock white card.
          toast: "cn-toast !font-sans !text-[15px] !bg-sign !text-sign-foreground !border-sign-line",
          description: "!text-sign-muted",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
