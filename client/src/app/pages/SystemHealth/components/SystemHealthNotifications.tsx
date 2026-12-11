import type { ServiceHealth } from "@app/client";
import { Alert, AlertActionCloseButton, AlertGroup, PageSection } from "@patternfly/react-core";
import { useEffect, useRef, useState } from "react";
import { formatRelativeTime, type DashboardStatus } from "../utils";

interface HealthNotification {
  id: string;
  title: string;
  description: string;
  variant: "danger" | "warning";
}

interface SystemHealthNotificationsProps {
  services: ServiceHealth[];
  overallStatus?: DashboardStatus;
  securesignStatusReason?: string | null;
}

const serviceImpact: Partial<Record<ServiceHealth["name"], string>> = {
  fulcio: "New certificate issuance may be blocked.",
  rekor: "Transparency log writes or searches may be affected.",
  tuf: "Trust metadata retrieval may be affected.",
  ctlog: "Certificate transparency may be affected.",
  trillian: "Transparency log storage may be affected.",
  tsa: "Timestamp issuance may be affected.",
};

const serviceLabel: Record<ServiceHealth["name"], string> = {
  fulcio: "Fulcio",
  rekor: "Rekor",
  tuf: "TUF",
  ctlog: "CT log",
  trillian: "Trillian",
  tsa: "TSA",
};

const getNotifications = ({
  services,
  overallStatus,
  securesignStatusReason,
}: SystemHealthNotificationsProps): HealthNotification[] => {
  const componentNotifications = services
    .filter((service) => service.status === "unhealthy")
    .map((service) => {
      const lastSuccessfulProbe = service.lastSuccessfulProbe;
      const lastSuccess = lastSuccessfulProbe ? Date.parse(lastSuccessfulProbe) : NaN;
      const details = [
        lastSuccessfulProbe && Number.isFinite(lastSuccess) && lastSuccess <= Date.now()
          ? `Last observed healthy ${formatRelativeTime(lastSuccessfulProbe)}.`
          : null,
        service.consecutiveFailures > 0 && `${service.consecutiveFailures} consecutive failures.`,
        serviceImpact[service.name],
      ].filter(Boolean);
      return {
        id: `service:${service.name}:${service.lastStateChange ?? "unknown"}`,
        title: `TAS component ${serviceLabel[service.name]} is down`,
        description: details.join(" "),
        variant: "danger" as const,
      };
    });
  const unknownServices = services
    .filter((service) => service.status === "unknown")
    .map((service) => serviceLabel[service.name]);
  const reason = securesignStatusReason?.trim();
  const degradedNotification =
    overallStatus === "Degraded" && componentNotifications.length === 0
      ? [
          {
            id: `deployment:${unknownServices.join(",")}:${reason ?? "unknown"}`,
            title: "TAS health is degraded",
            variant: "warning" as const,
            description: unknownServices.length
              ? `${unknownServices.join(", ")} status unavailable.${reason ? ` Operator readiness: ${reason}` : ""}`
              : reason
                ? `Operator readiness: ${reason}`
                : "Operator readiness requires attention.",
          },
        ]
      : [];

  return [...componentNotifications, ...degradedNotification];
};

export const SystemHealthNotifications: React.FC<SystemHealthNotificationsProps> = (props) => {
  const notifications = getNotifications(props);
  const dismissedIdsRef = useRef(new Set<string>());
  const [, forceUpdate] = useState(0);

  // A dismissed alert can return after recovery or after a new condition transition.
  useEffect(() => {
    const activeIds = new Set(notifications.map((notification) => notification.id));
    for (const id of dismissedIdsRef.current) {
      if (!activeIds.has(id)) dismissedIdsRef.current.delete(id);
    }
  }, [notifications]);

  const visible = notifications.filter(({ id }) => !dismissedIdsRef.current.has(id));
  if (visible.length === 0) return null;

  return (
    <PageSection aria-label="System Health notifications">
      <AlertGroup isLiveRegion>
        {visible.map(({ id, title, description, variant }) => (
          <Alert
            key={id}
            isInline
            variant={variant}
            title={title}
            actionClose={
              <AlertActionCloseButton
                title={title}
                variantLabel={`${variant} alert`}
                onClose={() => {
                  dismissedIdsRef.current.add(id);
                  forceUpdate((revision) => revision + 1);
                }}
              />
            }
          >
            {description}
          </Alert>
        ))}
      </AlertGroup>
    </PageSection>
  );
};
