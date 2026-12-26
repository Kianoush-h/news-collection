"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type LiveChartType from "./LiveChart";

type Props = ComponentProps<typeof LiveChartType>;

// The chart library is the largest script on the site; it loads only where a chart is drawn, after the
// numbers are already on the page. The placeholder keeps the card's height so nothing jumps.
const LiveChart = dynamic(() => import("./LiveChart"), {
  ssr: false,
  loading: () => <div className="glass-card animate-pulse" style={{ height: 320 }} aria-hidden="true" />,
});

export default function LiveChartLazy(props: Props) {
  return <LiveChart {...props} />;
}
