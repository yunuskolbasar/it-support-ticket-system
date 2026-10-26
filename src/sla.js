const HOUR = 60 * 60 * 1000;

// A target is "at risk" once less than this share of its window is left.
const AT_RISK_SHARE = 0.25;

const LABELS = {
  met: 'Met',
  breached: 'Breached',
  at_risk: 'At risk',
  on_track: 'On track',
};

function evaluateTarget(startIso, hours, achievedIso, now) {
  const start = Date.parse(startIso);
  const due = start + hours * HOUR;
  let state;
  if (achievedIso) {
    state = Date.parse(achievedIso) <= due ? 'met' : 'breached';
  } else if (now > due) {
    state = 'breached';
  } else if (due - now < hours * HOUR * AT_RISK_SHARE) {
    state = 'at_risk';
  } else {
    state = 'on_track';
  }
  return { state, label: LABELS[state], dueAt: new Date(due).toISOString() };
}

// Targets run on calendar hours from ticket creation; there are no business-hour calendars.
function evaluateSla(ticket, policy, now = Date.now()) {
  return {
    response: evaluateTarget(ticket.created_at, policy.response_hours, ticket.first_response_at, now),
    resolution: evaluateTarget(ticket.created_at, policy.resolution_hours, ticket.resolved_at, now),
  };
}

function worstState(sla) {
  const order = ['breached', 'at_risk', 'on_track', 'met'];
  return order.find((s) => sla.response.state === s || sla.resolution.state === s);
}

module.exports = { evaluateSla, worstState, LABELS };
