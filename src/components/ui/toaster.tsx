import { useToast } from "@/hooks/use-toast";
import { Toast, ToastClose, ToastDescription, ToastProvider, ToastTitle, ToastViewport } from "@/components/ui/toast";
import { NoorDynamicLogo } from "@/components/NoorDynamicLogo";

export function Toaster() {
  const { toasts, dismiss } = useToast();

  return (
    <ToastProvider duration={1800}>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast
            key={id}
            {...props}
            onClick={() => dismiss(id)}
            className="cursor-pointer"
          >
            <div
              className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center shrink-0 overflow-hidden"
              aria-hidden="true"
            >
              <NoorDynamicLogo customSize={24} variant="compact" animated={false} />
            </div>
            <div className="grid gap-1 min-w-0 flex-1 break-words">
              {title && <ToastTitle className="break-words">{title}</ToastTitle>}
              {description && <ToastDescription className="break-words">{description}</ToastDescription>}
            </div>
            {action}
            <ToastClose />
          </Toast>
        );
      })}
      <ToastViewport />
    </ToastProvider>
  );
}
