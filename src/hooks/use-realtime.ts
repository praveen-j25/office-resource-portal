"use client";

import { useEffect, useRef } from "react";
import Ably from "ably";

export function useRealtimeChannel(
  channelName: string | null,
  onEvent: (eventName: string, data: unknown) => void,
) {
  const callbackRef = useRef(onEvent);

  useEffect(() => {
    callbackRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!channelName) return;
    let cancelled = false;
    let client: Ably.Realtime | null = null;

    async function init() {
      try {
        const probe = await fetch("/api/realtime/auth");
        if (!probe.ok) return;
        const json = await probe.json();
        if (json?.disabled || cancelled) return;

        client = new Ably.Realtime({
          authUrl: "/api/realtime/auth",
        });

        const channel = client.channels.get(channelName!);
        channel.subscribe((msg) => {
          callbackRef.current(msg.name || "update", msg.data);
        });
      } catch {
        // Real-time is optional when ABLY_KEY is not configured
      }
    }

    init();

    return () => {
      cancelled = true;
      if (client) {
        try {
          client.close();
        } catch {
          // ignore
        }
      }
    };
  }, [channelName]);
}
