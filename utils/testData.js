// @ts-check

/**
 * Generates run-scoped, collision-free test data so repeated/parallel runs
 * never clash with leftover state from a previous run.
 */
function uniqueSuffix() {
  return `${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

function primaryEndpointName() {
  return `qa-callout-${uniqueSuffix()}`;
}

function receiverEndpointName() {
  return `qa-receiver-${uniqueSuffix()}`;
}

/**
 * The body sent by the "client" in the test. Includes an orderId we can
 * trace all the way through to the callout receiver to prove the template
 * engine (`oReqBody`) actually carried it across, rather than the callout
 * just hitting the receiver with a hardcoded/stale payload.
 */
function clientRequestPayload() {
  return {
    orderId: `ORD-${uniqueSuffix()}`,
    customer: 'qa-automation',
    amount: 42.5,
  };
}

module.exports = {
  primaryEndpointName,
  receiverEndpointName,
  clientRequestPayload,
};
