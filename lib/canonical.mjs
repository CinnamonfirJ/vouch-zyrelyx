export function canonical(row) {
  const {
    device_id,
    shipment,
    seq,
    boot_id,
    time,
    time_trust,
    type,
    value,
    source,
    prev_hash,
    detail,
  } = row;
  return JSON.stringify({
    version: 1,
    device_id,
    shipment,
    seq,
    boot_id,
    time,
    time_trust,
    type,
    value,
    source,
    prev_hash,
    detail,
  });
}
