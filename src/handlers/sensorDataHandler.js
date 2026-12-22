const supabase = require('../config/supabaseClient');
const { verifyReading, signedDataAck } = require('../services/securityService');
const { assertActiveDevice } = require('../services/deviceRegistry');
const { mirrorRecentTelemetry } = require('../services/telemetryStateService');

//memastikan event id sudah dibuat karena mau diisi
async function pastikanPeringatan(p) {
  if (!p.event_id) return;
  const { error } = await supabase.from('alert_logs').insert({
    id: p.event_id, device_id: p.device_id, alert_type: p.status,
  });
  if (!error) return;
  if (error.code !== '23505') throw new Error('INSERT alert_logs: ' + error.message);
  // Pesan ulang yang sah: peringatan sudah ada. Pastikan miliknya sendiri.
  const found = await supabase.from('alert_logs').select('device_id').eq('id', p.event_id).maybeSingle();
  if (found.error || !found.data) throw new Error('Peringatan duplikat belum dapat dibuktikan');
  if (found.data.device_id !== p.device_id) throw new Error('event_id milik perangkat lain');
}

//menyimpan telemetry ke database
async function persistReading(p) {
  const receivedAt = new Date().toISOString();
  const row = {
    device_id: p.device_id, nonce: p.nonce,
    co_ppm: p.co_ppm, co2_ppm: p.co2_ppm,
    co_peak_ppm: p.co_peak_ppm, co2_peak_ppm: p.co2_peak_ppm,
    co_peak_second: p.co_peak_second, co2_peak_second: p.co2_peak_second,
    co_level: p.co_level, co2_level: p.co2_level,
    buzzer_state: p.buzzer_state, event_id: p.event_id,
    window_status: p.window_status,
    measured_at: p.time_valid ? new Date(p.timestamp * 1000).toISOString() : receivedAt,
    received_at: receivedAt,
  };

  if ((process.env.WRITE_STATUS_COLUMN || '').trim().toLowerCase() === 'true') row.status = p.status;
  const { error } = await supabase.from('sensor_readings').insert(row);
  if (!error) return 'new';
  if (error.code !== '23505') throw new Error('INSERT sensor_readings: ' + error.message);
  const found = await supabase.from('sensor_readings').select('id')
    .eq('device_id', p.device_id).eq('nonce', p.nonce).maybeSingle();
  if (found.error || !found.data) throw new Error('Duplicate belum dapat dibuktikan di database');
  return 'duplicate';
}

//menangani pesan telemetry dari perangkat
async function handleSensorMessage(mqttClient, rawPayload, topicDeviceId = null) {
  try {
    const p = verifyReading(JSON.parse(rawPayload.toString('utf8')));
    if (topicDeviceId && p.device_id !== topicDeviceId) {
      throw new Error('device_id payload tidak cocok dengan topik MQTT');
    }
    if (p.demo && process.env.ALLOW_DEMO_READINGS !== 'true') {
      throw new Error('Pembacaan simulasi diblokir (ALLOW_DEMO_READINGS=false)');
    }
    await assertActiveDevice(p.device_id);
    await pastikanPeringatan(p);
    const status = await persistReading(p);
    try {
      await mirrorRecentTelemetry(p);
    } catch (err) {
      console.error('[STATE MIRROR]', p.device_id, err.message);
    }
    mqttClient.publish('aeros/' + p.device_id + '/telemetry/ack',
      JSON.stringify(signedDataAck(p.device_id, p.nonce)), { qos: 1, retain: false },
      (err) => { if (err) console.error('[ACK DATA]', err.message); });
    console.log('[READING]', p.device_id, p.nonce, status,
      p.time_valid ? 'timestamp-valid' : 'estimated-time', p.demo ? 'DEMO' : 'REAL');
  } catch (err) {
    console.warn('[READING REJECTED]', err.message);
  }
}
module.exports = { handleSensorMessage, persistReading, pastikanPeringatan };

