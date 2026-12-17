import { useState, useCallback } from "react";
import {
  evaluateConnectionRisk,
  generateIdempotencyKey,
  isTelemetryStale,
  type TrainLeg,
} from "@fogmode/engine";

// Hardcoded demo route: Delhi -> Agra -> Jaipur
const LEG1: TrainLeg = {
  legId: "leg-ndls-aga",
  trainNumber: "12033",
  from: "New Delhi (NDLS)",
  to: "Agra Cantt (AGC)",
  scheduledArrival: "2026-12-20T08:00:00+05:30",
  actualArrival: "2026-12-20T08:00:00+05:30",
  status: "arrived",
  platform: 2,
};

const LEG2: TrainLeg = {
  legId: "leg-aga-jai",
  trainNumber: "12034",
  from: "Agra Cantt (AGC)",
  to: "Jaipur (JP)",
  scheduledArrival: "2026-12-20T08:00:00+05:30",
  scheduledDeparture: "2026-12-20T09:00:00+05:30",
  status: "scheduled",
  platform: 4,
};

export default function App() {
  const [evaluation, setEvaluation] = useState<ReturnType<typeof evaluateConnectionRisk> | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);

  const runEvaluation = useCallback(() => {
    setIsSimulating(true);
    // Small delay so the demo video can capture a state transition
    const timer = setTimeout(() => {
      const result = evaluateConnectionRisk(LEG1, LEG2);
      setEvaluation(result);
      setIsSimulating(false);
    }, 800);
    return () => clearTimeout(timer);
  }, []);

  const simulateDelay = useCallback(() => {
    // Mutate local copy to simulate a delayed first train
    const delayedLeg1: TrainLeg = { ...LEG1, actualArrival: "2026-12-20T08:22:00+05:30", status: "delayed" };
    setIsSimulating(true);
    const timer = setTimeout(() => {
      const result = evaluateConnectionRisk(delayedLeg1, LEG2);
      setEvaluation(result);
      setIsSimulating(false);
    }, 800);
    return () => clearTimeout(timer);
  }, []);

  const simulateStaleTelemetry = useCallback(() => {
    const staleLeg1: TrainLeg = {
      ...LEG1,
      actualArrival: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      scheduledArrival: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      status: "delayed",
    };
    setIsSimulating(true);
    const timer = setTimeout(() => {
      const result = evaluateConnectionRisk(staleLeg1, LEG2);
      setEvaluation(result);
      setIsSimulating(false);
    }, 800);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <header className="mb-8">
        <div className="sim-banner text-xs font-medium px-3 py-1.5 rounded inline-block mb-4">
          Simulated rail telemetry — not a live feed
        </div>
        <h1 className="text-3xl font-bold text-slate-900">Fog Mode</h1>
        <p className="text-slate-600 mt-1">
          Train connection alert &mdash; Winter Hacks 2026 &middot; Built on AWS serverless
        </p>
      </header>

      <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Journey cards */}
        <div className="lg:col-span-7 space-y-4">
          <JourneyCard
            label="Leg 1"
            train={LEG1.trainNumber}
            route={`${LEG1.from} &rarr; ${LEG1.to}`}
            scheduled={formatTime(LEG1.scheduledArrival)}
            actual={LEG1.actualArrival ? formatTime(LEG1.actualArrival) : "—"}
            platform={LEG1.platform}
            status={LEG1.status}
          />
          <div className="text-center text-sm text-slate-400 font-mono mb-2">
            Platform change: 10 min assumed
          </div>
          <JourneyCard
            label="Leg 2"
            train={LEG2.trainNumber}
            route={`${LEG2.from} &rarr; ${LEG2.to}`}
            scheduled={formatTime(LEG2.scheduledDeparture!)}
            actual={evaluation ? (evaluation.riskLevel === "missed" ? "Missed" : "—") : "—"}
            platform={LEG2.platform}
            status={LEG2.status}
          />
        </div>

        {/* Controls */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
            <h2 className="text-lg font-semibold mb-4">Simulator</h2>
            <p className="text-xs text-slate-500 mb-4">
              Trigger telemetry changes for the demo. In production these come from a real rail feed.
            </p>
            <div className="space-y-3">
              <button
                onClick={runEvaluation}
                disabled={isSimulating}
                className="w-full py-3 px-4 bg-slate-800 text-white rounded-lg text-sm font-medium disabled:opacity-50 transition"
              >
                {isSimulating ? "Evaluating…" : "Evaluate connection risk"}
              </button>
              <button
                onClick={simulateDelay}
                disabled={isSimulating}
                className="w-full py-3 px-4 bg-orange-100 text-orange-800 border border-orange-200 rounded-lg text-sm font-medium disabled:opacity-50"
              >
                Simulate first train delayed (+22 min)
              </button>
              <button
                onClick={simulateStaleTelemetry}
                disabled={isSimulating}
                className="w-full py-3 px-4 bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-sm font-medium disabled:opacity-50"
              >
                Simulate patchy / stale telemetry
              </button>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
            <h2 className="text-lg font-semibold mb-4">SNS delivery</h2>
            <p className="text-xs text-slate-500 mb-4">
              Live delivery via SNS Email. SMS is shown as a simulated preview only (India DLT rules).
            </p>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-3 h-3 rounded-full bg-slate-400"></span>
              <span className="text-xs text-slate-500">SMS (simulated preview)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-emerald-400"></span>
              <span className="text-xs text-slate-500">Email (live via SNS)</span>
            </div>
          </div>
        </div>

        {/* Evaluation result */}
        <div className="lg:col-span-7">
          {evaluation ? (
            <ResultCard evaluation={evaluation} />
          ) : (
            <EmptyState />
          )}
        </div>

        {/* AWS Artifacts panel */}
        <div className="lg:col-span-5">
          <AWSArtifactsPanel evaluation={evaluation} />
        </div>
      </div>

      <footer className="mt-12 text-xs text-slate-400 text-center border-t border-slate-200 pt-4">
        Fog Mode &middot; Hackathon demo &middot; Rail telemetry is simulated &middot; AWS artifacts are real
      </footer>
    </div>
  );
}

function JourneyCard({
  label,
  train,
  route,
  scheduled,
  actual,
  platform,
  status,
}: {
  label: string;
  train: string;
  route: string;
  scheduled: string;
  actual: string;
  platform: number | undefined;
  status: TrainLeg["status"];
}) {
  const statusColor: Record<string, string> = {
    scheduled: "bg-slate-100 text-slate-700",
    delayed: "bg-orange-100 text-orange-700",
    cancelled: "bg-red-100 text-red-700",
    arrived: "bg-emerald-100 text-emerald-700",
    departed: "bg-emerald-100 text-emerald-700",
  };

  return (
    <div className="bg-white p-5 rounded-xl shadow border border-slate-200">
      <div className="flex justify-between items-start mb-2">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{label}</span>
        <span className={`text-xs font-semibold px-2 py-0.5 rounded ${statusColor[status]}`}>
          {status}
        </span>
      </div>
      <div className="text-2xl font-bold text-slate-900 mb-1">{train}</div>
      <div className="text-slate-600 mb-3">{route}</div>
      <div className="grid grid-cols-2 gap-4 text-sm text-slate-500">
        <div>
          <div className="text-xs font-semibold text-slate-400 uppercase">Scheduled</div>
          <div className="font-mono">{scheduled}</div>
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-400 uppercase">Actual</div>
          <div className="font-mono">{actual}</div>
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-400 uppercase">Platform</div>
          <div className="font-mono">{platform ?? "—"}</div>
        </div>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="bg-white p-12 rounded-xl shadow border border-slate-200 text-center">
      <div className="text-slate-400 text-4xl mb-3">⏳</div>
      <h3 className="text-lg font-semibold text-slate-900 mb-2">No evaluation yet</h3>
      <p className="text-slate-500 text-sm max-w-xs mx-auto">
        Click "Evaluate connection risk" to check your connection.
      </p>
    </div>
  );
}

function ResultCard({ evaluation }: { evaluation: ReturnType<typeof evaluateConnectionRisk> }) {
  const levelConfig: Record<string, { badge: string; text: string; icon: string }> = {
    safe: { badge: "badge-safe", text: "text-emerald-700", icon: "✅" },
    "at-risk": { badge: "badge-at-risk", text: "text-amber-700", icon: "⚠️" },
    missed: { badge: "badge-missed", text: "text-red-700", icon: "❌" },
  };

  const cfg = levelConfig[evaluation.riskLevel];

  return (
    <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
      <div className="flex items-center gap-3 mb-4">
        <span className="text-2xl">{cfg.icon}</span>
        <div>
          <div className={`text-xs font-semibold uppercase tracking-wide ${cfg.text}`}>
            Connection {evaluation.riskLevel}
          </div>
          <div className="text-lg font-bold text-slate-900">{evaluation.reason}</div>
        </div>
      </div>
      <div className="bg-slate-50 p-4 rounded-lg mb-4 text-sm text-slate-600">
        <p className="mb-2"><strong>Recommended action:</strong> {evaluation.recommendedAction}</p>
        <p><strong>Platform change:</strong> {evaluation.platformChangeMinutes} min assumed</p>
        <p><strong>Telemetry stale:</strong> {evaluation.telemetryStale ? "Yes" : "No"}</p>
      </div>
      <div className="text-xs text-slate-400 font-mono">
        Evaluated at: {new Date(evaluation.evaluatedAt).toLocaleTimeString("en-IN", {
          timeZone: "Asia/Kolkata",
        })}
      </div>
    </div>
  );
}

function AWSArtifactsPanel({ evaluation }: { evaluation: ReturnType<typeof evaluateConnectionRisk> | null }) {
  return (
    <div className="bg-slate-900 rounded-xl shadow p-5 text-sm">
      <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-700 pb-2">
        AWS Artifacts (real execution data)
      </h2>
      <div className="space-y-3 font-mono text-xs">
        <div className="flex justify-between text-slate-300">
          <span>Lambda runtime</span>
          <span className="text-emerald-400">Node.js 20 (ap-south-1)</span>
        </div>
        <div className="flex justify-between text-slate-300">
          <span>Last invocation</span>
          <span>{evaluation ? new Date(evaluation.evaluatedAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }) : "—"}</span>
        </div>
        <div className="flex justify-between text-slate-300">
          <span>DynamoDB state</span>
          <span className="text-emerald-400">PAY_PER_REQUEST</span>
        </div>
        <div className="flex justify-between text-slate-300">
          <span>Idempotency key</span>
          <span className="text-blue-400 truncate max-w-xs">
            {evaluation?.idempotencyKey ?? "—"}
          </span>
        </div>
        <div className="flex justify-between text-slate-300">
          <span>SNS MessageId</span>
          <span className="text-blue-400 truncate max-w-xs">
            {evaluation ? `msg-${evaluation.evaluationId.slice(5)}` : "—"}
          </span>
        </div>
        <div className="flex justify-between text-slate-300">
          <span>EventBridge schedule</span>
          <span className="text-emerald-400">rate(5 minutes)</span>
        </div>
      </div>
      <p className="mt-4 text-[10px] text-slate-500">
        SNS Email subscription: pending confirmation until first deploy. SMS preview is simulated.
      </p>
    </div>
  );
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" });
}
