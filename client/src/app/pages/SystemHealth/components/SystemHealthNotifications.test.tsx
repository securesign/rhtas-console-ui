import type { ServiceHealth } from "@app/client";
import { systemHealthMock } from "@app/queries/mocks/system-health";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { SystemHealthNotifications } from "./SystemHealthNotifications";

const services = systemHealthMock.services;
const withStatus = (name: ServiceHealth["name"], status: ServiceHealth["status"]) =>
  services.map((service) =>
    service.name === name
      ? {
          ...service,
          status,
          consecutiveFailures: 3,
          lastSuccessfulProbe: "2026-12-10T09:00:00Z",
          lastStateChange: "2026-12-10T09:30:00Z",
        }
      : service,
  );

describe("SystemHealthNotifications", () => {
  test("does not invent notifications for healthy or unknown services", () => {
    const { rerender } = render(<SystemHealthNotifications services={services} />);
    expect(screen.queryByLabelText("System Health notifications")).not.toBeInTheDocument();

    rerender(<SystemHealthNotifications services={withStatus("fulcio", "unknown")} />);
    expect(screen.queryByLabelText("System Health notifications")).not.toBeInTheDocument();
  });

  test("explains a degraded deployment when only operator readiness is affected", () => {
    render(
      <SystemHealthNotifications
        services={services}
        overallStatus="Degraded"
        securesignStatusReason="Ready=False (reason: Creating)"
      />,
    );
    expect(screen.getByText("TAS health is degraded")).toBeInTheDocument();
    expect(screen.getByText("Operator readiness: Ready=False (reason: Creating)")).toBeInTheDocument();
    expect(screen.getByText("TAS health is degraded").closest(".pf-v6-c-alert")).toHaveClass("pf-m-warning");
    expect(screen.getByRole("button", { name: /close warning alert/i })).toBeInTheDocument();
  });

  test("uses unavailable wording for unknown components without inventing a failure", () => {
    render(<SystemHealthNotifications services={withStatus("rekor", "unknown")} overallStatus="Degraded" />);
    expect(screen.getByText("TAS health is degraded")).toBeInTheDocument();
    expect(screen.getByText("Rekor status unavailable.")).toBeInTheDocument();
    expect(screen.queryByText("TAS component Rekor is down")).not.toBeInTheDocument();
    expect(screen.getByText("TAS health is degraded").closest(".pf-v6-c-alert")).toHaveClass("pf-m-warning");
  });

  test("shows an observed component outage with a dismissible, accessible alert", async () => {
    const user = userEvent.setup();
    render(<SystemHealthNotifications services={withStatus("fulcio", "unhealthy")} />);

    const notification = screen.getByLabelText("System Health notifications");
    expect(within(notification).getByText("TAS component Fulcio is down")).toBeInTheDocument();
    expect(within(notification).getByText("TAS component Fulcio is down").closest(".pf-v6-c-alert")).toHaveClass(
      "pf-m-danger",
    );
    expect(notification).toHaveTextContent("3 consecutive failures.");
    expect(notification).toHaveTextContent("New certificate issuance may be blocked.");
    await user.click(within(notification).getByRole("button", { name: /close danger alert/i }));
    expect(screen.queryByLabelText("System Health notifications")).not.toBeInTheDocument();
  });

  test("does not repeat a dismissed notification on refresh, but shows a new outage after recovery", async () => {
    const user = userEvent.setup();
    const failed = withStatus("rekor", "unhealthy");
    const { rerender } = render(<SystemHealthNotifications services={failed} />);
    await user.click(screen.getByRole("button", { name: /close danger alert/i }));

    rerender(<SystemHealthNotifications services={[...failed]} />);
    expect(screen.queryByText("TAS component Rekor is down")).not.toBeInTheDocument();

    rerender(<SystemHealthNotifications services={services} />);
    rerender(<SystemHealthNotifications services={failed} />);
    expect(screen.getByText("TAS component Rekor is down")).toBeInTheDocument();
  });

  test("notifies about a down TUF service without a separate metadata-expiry notice", () => {
    render(<SystemHealthNotifications services={withStatus("tuf", "unhealthy")} overallStatus="Degraded" />);

    expect(screen.getByText("TAS component TUF is down")).toBeInTheDocument();
    expect(screen.queryByText("TUF root metadata expired")).not.toBeInTheDocument();
    expect(screen.queryByText("TAS health is degraded")).not.toBeInTheDocument();
  });

  test("does not announce a future last successful probe as though it happened", () => {
    const future = withStatus("fulcio", "unhealthy").map((service) =>
      service.name === "fulcio" ? { ...service, lastSuccessfulProbe: "2099-01-01T00:00:00Z" } : service,
    );
    render(<SystemHealthNotifications services={future} />);
    expect(screen.getByText("TAS component Fulcio is down")).toBeInTheDocument();
    expect(screen.queryByText(/Last observed healthy/)).not.toBeInTheDocument();
  });
});
