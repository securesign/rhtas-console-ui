import { Alert } from "@patternfly/react-core";
import type { DashboardStatus, ServiceStatus } from "../utils";

interface ServiceSummary {
  name: string;
  status: ServiceStatus;
}

interface SystemHealthBannerProps {
  overallStatus: DashboardStatus;
  services: ServiceSummary[];
  securesignStatus: ServiceStatus;
  securesignStatusReason?: string;
}

export const SystemHealthBanner: React.FC<SystemHealthBannerProps> = ({
  overallStatus,
  services,
  securesignStatus,
  securesignStatusReason,
}) => {
  const affectedServices = services.filter(({ status }) => status === "unhealthy").map(({ name }) => name);
  const unknownServices = services.filter(({ status }) => status === "unknown").map(({ name }) => name);
  const isDown = overallStatus === "Down";
  const isUnavailable = overallStatus === "Unavailable";
  const isHealthy = overallStatus === "Healthy";
  const operatorReason = securesignStatusReason?.trim();
  const serviceSummary = [
    affectedServices.length > 0 ? `${affectedServices.join(", ")} down` : null,
    unknownServices.length > 0 ? `${unknownServices.join(", ")} status unavailable` : null,
  ]
    .filter(Boolean)
    .join("; ");
  const showOperatorFallback =
    !operatorReason && affectedServices.length === 0 && unknownServices.length === 0 && overallStatus === "Degraded";

  return (
    <Alert
      isInline
      variant={isDown ? "danger" : isHealthy ? "success" : "warning"}
      title={`Overall health: ${isUnavailable ? "Unavailable" : overallStatus}`}
    >
      {isHealthy && <div>All monitored services are healthy.</div>}
      {serviceSummary && <div>{serviceSummary}.</div>}
      {isUnavailable && !operatorReason && unknownServices.length === 0 && (
        <div>Service status details are unavailable.</div>
      )}
      {securesignStatus !== "healthy" && (operatorReason || showOperatorFallback) && (
        <div>
          {securesignStatus === "unknown"
            ? operatorReason
              ? `Operator readiness status is unavailable: ${operatorReason}`
              : "Operator readiness status is unavailable."
            : operatorReason
              ? `The operator reports the deployment as not ready: ${operatorReason}`
              : "The operator reports the deployment as not ready."}
        </div>
      )}
    </Alert>
  );
};
