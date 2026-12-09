import * as React from "react";
import { useRadixContentScrollLock } from "@/hooks/useModalScrollLock";

export function useMergedRef<T>(
  forwardedRef: React.ForwardedRef<T>
): [React.MutableRefObject<T | null>, (node: T | null) => void] {
  const localRef = React.useRef<T | null>(null);
  const mergedRef = React.useCallback(
    (node: T | null) => {
      localRef.current = node;
      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef]
  );
  return [localRef, mergedRef];
}

export function RadixPortalScrollLock({
  contentRef,
  ownerLabel,
}: {
  contentRef: React.RefObject<HTMLElement | null>;
  ownerLabel: string;
}) {
  useRadixContentScrollLock(contentRef, ownerLabel);
  return null;
}
