//! Experimental multimode native oracle. This package is not wired into the
//! physical TX pipeline until the P3-P9 integration gates have passed.
//! PCM transport is a little-endian f32 Buffer at exactly 12,000 Hz.
use mfsk_core::{
    decoder::{AnyDecoder, AnyExtras, SlotInput, Depth, ApMode, Ft8Strategy, Ft4Strategy},
    encoder::{encode, TxAudio},
    registry::Mode,
};
use napi::{bindgen_prelude::Buffer, Error, Result, Status};
use napi_derive::napi;
use std::sync::{Arc, OnceLock, Mutex, atomic::{AtomicU32, Ordering}};
use std::collections::HashMap;



#[napi(object)]
pub struct Waveform {
    pub canonical_text: String,
    pub sample_rate: u32,
    pub sample_count: u32,
    /// Interleaving is not permitted: mono f32 little-endian bytes.
    pub pcm_f32_le: Buffer,
}

#[napi(object)]
pub struct NativeDecodeRow {
    pub text: String,
    pub frequency_hz: f64,
    pub snr_db: f64,
    pub dt_seconds: f64,
    /// Protocol-field calls from an accepted FT8/FT4 77-bit packet.
    pub learned_callsigns: Vec<String>,
}

#[napi(object)]
pub struct NativeJttyUpdate {
    pub id: String,
    pub text: String,
    pub state: String,
    pub frequency_hz: f64,
    pub start_seconds: f64,
    pub end_seconds: f64,
    pub snr_db: f64,
}

fn invalid(reason: impl Into<String>) -> Error {
    Error::new(Status::InvalidArg, reason.into())
}

fn validate_audio_frequency(f0: f64) -> Result<f32> {
    if !f0.is_finite() || !(100.0..=5500.0).contains(&f0) {
        return Err(invalid("audio carrier must be finite and between 100 and 5500 Hz"));
    }
    Ok(f0 as f32)
}

fn to_pcm(audio: Vec<f32>, canonical_text: String) -> Result<Waveform> {
    if audio.is_empty() || audio.len() > (12_000 * 310) {
        return Err(invalid("empty or oversized waveform"));
    }
    if !audio.iter().all(|x| x.is_finite()) {
        return Err(invalid("non-finite waveform samples"));
    }
    let mut bytes = Vec::with_capacity(audio.len() * 4);
    for sample in audio.iter() {
        bytes.extend_from_slice(&sample.to_le_bytes());
    }
    Ok(Waveform {
        canonical_text,
        sample_rate: 12_000,
        sample_count: u32::try_from(audio.len()).map_err(|_| invalid("waveform too large"))?,
        pcm_f32_le: Buffer::from(bytes),
    })
}

fn from_pcm(pcm: &Buffer) -> Result<Vec<f32>> {
    if pcm.len() % 4 != 0 || pcm.len() > 12_000 * 310 * 4 {
        return Err(invalid("PCM must be f32 little-endian mono at 12 kHz, <=310 seconds"));
    }
    let samples: Vec<f32> = pcm.chunks_exact(4)
        .map(|s| f32::from_le_bytes([s[0], s[1], s[2], s[3]]))
        .collect();
    if !samples.iter().all(|s| s.is_finite()) {
        return Err(invalid("PCM contains NaN or infinity"));
    }
    Ok(samples)
}

#[napi]
pub fn codec_version() -> String {
    "mfsk-core/0.17.0; tx5dr-fork/8ce588da3c77; tx5dr-napi/0.1.0".to_owned()
}

#[napi]
pub fn supported_modes() -> Vec<String> {
    let mut modes: Vec<String> = Mode::ALL.iter().map(|m| m.name().to_owned()).collect();
    modes.push("MSK144".to_owned());
    modes.push("JTTY".to_owned());
    modes
}

/// Encodes FT8, FT4, WSPR or an exact Q65-xx submode (e.g. Q65-60B).
/// Message canonicalisation is intentionally returned: the caller must compare
/// requested text with transmitted text before granting PTT.
#[napi]
pub fn encode_slotted(mode: String, text: String, audio_hz: f64) -> Result<Waveform> {
    let f0 = validate_audio_frequency(audio_hz)?;
    let protocol = Mode::from_name(&mode)
        .ok_or_else(|| invalid(format!("unsupported slotted protocol: {mode}")))?;
    let tx = encode(protocol, &text).map_err(|e| invalid(e.to_string()))?;
    to_pcm(tx.synthesize(&TxAudio::new(12_000, f0)), tx.text().to_owned())
}

#[napi]
pub fn decode_slotted(mode: String, pcm_f32_le: Buffer) -> Result<Vec<NativeDecodeRow>> {
    let protocol = Mode::from_name(&mode)
        .ok_or_else(|| invalid(format!("unsupported slotted protocol: {mode}")))?;
    let samples = from_pcm(&pcm_f32_le)?;
    let mut decoder = AnyDecoder::with_defaults(protocol);
    configure_slot_decoder(&mode, &mut decoder);
    let result = decoder.decode(&SlotInput::f32(&samples));
    Ok(result.rows.into_iter().map(|r| NativeDecodeRow {
        text: r.decoded.text,
        frequency_hz: f64::from(r.decoded.freq_hz),
        snr_db: f64::from(r.decoded.snr_db),
        dt_seconds: f64::from(r.decoded.dt_sec),
        learned_callsigns: if mode == "FT8" || mode == "FT4" {
            r.detail.info.get(..77)
                .map(mfsk_core::msg::wsjt77::callsigns_in_message)
                .unwrap_or_default()
        } else {
            Vec::new()
        },
    }).collect())
}

/// JTTY (non-slotted) message encoder; the user-facing TX scheduler must
/// provide PTT and stop conditions, rather than using a fixed FT8 slot.
#[napi]
pub fn encode_jtty(text: String, audio_hz: f64) -> Result<Waveform> {
    let f0 = validate_audio_frequency(audio_hz)?;
    use mfsk_core::jtty::{pack::{tones, ExchangeProfile}, tx};
    let symbols = tones(&text, ExchangeProfile::Unknown)
        .map_err(|e| invalid(format!("JTTY pack failure: {e:?}")))?
        .ok_or_else(|| invalid("JTTY text has no valid frames"))?;
    to_pcm(tx::synth_f32(&symbols, f0, 0.7), mfsk_core::jtty::pack::normalize(&text))
}

/// Single-buffer offline oracle. A persistent JTTY session will be exposed
/// separately before real-time UI integration: do not call this once per chunk.
#[napi]
pub fn decode_jtty_recording(pcm_f32_le: Buffer, audio_hz: f64) -> Result<Vec<NativeJttyUpdate>> {
    let f0 = validate_audio_frequency(audio_hz)?;
    let input = from_pcm(&pcm_f32_le)?;
    let pcm: Vec<i16> = input.iter().map(|&s| (s * 32767.0).round().clamp(-32768.0, 32767.0) as i16).collect();
    use mfsk_core::jtty::{rx::{Receiver, Stream, Params}, assemble::UpdateKind};
    let mut params = Params::default();
    params.f0_hz = f0;
    let mut stream = Stream::new(Arc::new(Receiver::new()), params);
    let mut updates = Vec::new();
    let mut on_update = |u: mfsk_core::jtty::assemble::MessageUpdate| {
        let state = match u.kind {
            UpdateKind::Growing => "growing",
            UpdateKind::Complete => "complete",
            UpdateKind::Expired => "expired",
            UpdateKind::ReceptionEnded => "reception-ended",
            _ => "reception-ended", // v0.15 UpdateKind is non-exhaustive
        };
        updates.push(NativeJttyUpdate {
            id: u.id.to_string(), text: u.text, state: state.to_owned(),
            frequency_hz: u.f1_hz as f64, start_seconds: u.start_s,
            end_seconds: u.end_s, snr_db: u.snr_db as f64,
        });
    };
    stream.push(&pcm, &mut on_update);
    stream.finish(&mut on_update);
    Ok(updates)
}

/// MSK144 standard-message modulator; 5/10/15/30 s schedules and repeated
/// waveform policy belong to the TX runtime, not to this native package.
#[napi]
pub fn encode_msk144_standard(
    call1: String, call2: String, report: String, period_s: u32,
) -> Result<Waveform> {
    if ![5, 10, 15, 30].contains(&period_s) {
        return Err(invalid("MSK144 period must be 5, 10, 15 or 30 s"));
    }
    let pcm = mfsk_core::msk144::tx::synthesize_standard(
        &call1, &call2, &report, period_s, 0.7
    ).ok_or_else(|| invalid("unsupported MSK144 standard message"))?;
    to_pcm(pcm, format!("{call1} {call2} {report}"))
}


/// Experimental MSK40 40 ms shorthand TX vector, not a physical PTT capability.
/// MSK144 standard frames and this 32/16 LDPC shorthand are different formats.
#[napi]
pub fn encode_msk40_shorthand(
    call1: String, call2: String, report: String, period_s: u32,
) -> Result<Waveform> {
    let pcm=mfsk_core::msk144::msk40::synthesize(&call1,&call2,&report,period_s)
        .ok_or_else(|| invalid("invalid MSK40 call, report or T/R period"))?;
    to_pcm(pcm,format!("<{} {}> {}",call1.trim().to_ascii_uppercase(),
        call2.trim().to_ascii_uppercase(),report.trim().to_ascii_uppercase()))
}

/// Known-call offline MSK40 reference-only decoder. Not a full short-ping RX.
#[napi]
pub fn decode_msk40_known_calls(
    pcm_f32_le: Buffer, call1: String, call2: String,
) -> Result<Option<String>> {
    let pcm=from_pcm(&pcm_f32_le)?;
    Ok(mfsk_core::msk144::msk40::decode_known_calls(&pcm,&call1,&call2))
}

/// Offline MSK144 burst oracle. Production will use the persistent stream
/// and pass each 0.6 s window through a dedicated worker.
#[napi]
pub fn decode_msk144_recording(pcm_f32_le: Buffer, audio_hz: f64) -> Result<Vec<NativeDecodeRow>> {
    let f0 = validate_audio_frequency(audio_hz)?;
    let input = from_pcm(&pcm_f32_le)?;
    let pcm: Vec<i16> = input.iter().map(|&s| (s * 32767.0).round().clamp(-32768.0, 32767.0) as i16).collect();
    let mut stream = mfsk_core::msk144::decode::Stream::new(f0, 200.0, Depth::Deep, None);
    let mut rows = Vec::new();
    stream.push(&pcm, &mut |r| rows.push(NativeDecodeRow {
        text: r.message, frequency_hz: r.freq_hz as f64,
        snr_db: r.snr_db as f64, dt_seconds: r.t_s,
        learned_callsigns: Vec::new(),
    }));
    Ok(rows)
}

/// Apply reference-calibrated searches to the actual TX-5DR decoder.
/// No message-specific filters or goldens enter the production DSP path.
fn configure_slot_decoder(mode: &str, decoder: &mut AnyDecoder) {
    match mode {
        "WSPR" => decoder.params_mut().band_hz = (1400.0, 1620.0),
        name if name.starts_with("Q65-") => decoder.params_mut().band_hz = (200.0, 3000.0),
        _ => {}
    }
    match decoder.extras_mut() {
        AnyExtras::Wspr(options) => {
            // wsprd's 10,000 Fano cycles/bit are needed for the -23 dB
            // G8VDQ reference signal; GUI Deep defaults to only 500.
            options.max_cycles_per_bit = Some(10_000);
            options.search.max_candidates = Some(100);
            options.search.score_threshold = Some(0.05);
        }
        AnyExtras::Q65(options) => {
            // Wide time search recovers off-air 60A EME signals that
            // a narrow nominal-slot default misses.
            let period_sec = mode.trim_start_matches("Q65-")
                .chars().take_while(|c| c.is_ascii_digit())
                .collect::<String>().parse::<f32>().unwrap_or(60.0);
            let tolerance_sec = (period_sec / 2.0).clamp(7.5, 150.0);
            options.search.time_tolerance_early_sec = Some(tolerance_sec);
            options.search.time_tolerance_late_sec = Some(tolerance_sec);
            options.search.score_threshold = Some(0.05);
            options.search.max_candidates = Some(16);
        }
        _ => {}
    }
}

#[napi(object)]
pub struct FrameDiagnostics {
    pub mode: String,
    pub depth: u32,
    pub threads: u32,
    pub ap_mode: String,
    pub strategy: String,
    pub sync_min: f64,
    pub max_candidates: u32,
    pub osd: bool,
}

// A bounded Rayon pool is shared by sessions in the same isolated decoder
// process. A change to worker count never touches physical TX or the radio.
static DECODE_POOLS: OnceLock<Mutex<HashMap<u32, Arc<rayon::ThreadPool>>>> = OnceLock::new();

fn decoder_pool(threads: u32) -> Result<Arc<rayon::ThreadPool>> {
    if !(1..=4).contains(&threads) {
        return Err(invalid("decoder thread count must be between 1 and 4"));
    }
    let pools = DECODE_POOLS.get_or_init(|| Mutex::new(HashMap::new()));
    let mut cache = pools.lock().map_err(|_| invalid("thread pool cache lock poisoned"))?;
    if let Some(pool) = cache.get(&threads) { return Ok(Arc::clone(pool)); }
    let pool = Arc::new(rayon::ThreadPoolBuilder::new()
        .num_threads(threads as usize)
        .thread_name(move |i| format!("tx5dr-mfsk-{threads}-{i}"))
        .build().map_err(|e| invalid(format!("decoder pool init failed: {e}")))?);
    cache.insert(threads, Arc::clone(&pool));
    Ok(pool)
}

/// Persistent per-channel, per-mode receiver. The Node worker owns these
/// handles and must cancel/dispose the session when its generation changes.
#[napi]
pub struct SlottedSession {
    mode: String,
    inner: std::sync::Mutex<AnyDecoder>,
    // 0 preserves mfsk-core's original global Rayon policy when no
    // user override exists. Explicit 1..4 scopes the actual decode work.
    threads: AtomicU32,
    last_threads: AtomicU32,
}

#[napi]
impl SlottedSession {
    #[napi(constructor)]
    pub fn new(mode: String) -> Result<Self> {
        let protocol = Mode::from_name(&mode)
            .ok_or_else(|| invalid(format!("unknown slotted mode: {mode}")))?;
        let mut decoder = AnyDecoder::with_defaults(protocol);
        configure_slot_decoder(&mode, &mut decoder);
        Ok(Self { mode, inner: std::sync::Mutex::new(decoder), threads: AtomicU32::new(0), last_threads: AtomicU32::new(0) })
    }

    /// Seed a fresh slot decoder from the receiver-level registry. The
    /// decoder retains only this slot's staged/a7/DSP state.
    #[napi]
    pub fn preload_callsigns(&self, calls: Vec<String>) -> Result<()> {
        if self.mode != "FT8" && self.mode != "FT4" {
            return Ok(());
        }
        let mut decoder = self.inner.lock().map_err(|_| invalid("decoder lock poisoned"))?;
        for call in calls {
            decoder.learn_callsign(&call);
        }
        Ok(())
    }

    #[napi]
    pub fn decode(
        &self, pcm_f32_le: Buffer, period_index: Option<i32>, early_prefix: Option<bool>,
    ) -> Result<Vec<NativeDecodeRow>> {
        let prefix = early_prefix.unwrap_or(false);
        if prefix && self.mode != "FT8" {
            return Err(invalid("early-prefix state is currently implemented only for FT8"));
        }
        let audio = from_pcm(&pcm_f32_le)?;
        let mut slot = SlotInput::f32(&audio);
        slot.period = period_index.map(i64::from);
        let run = || -> Result<Vec<NativeDecodeRow>> {
            self.last_threads.store(rayon::current_num_threads() as u32, Ordering::Release);
            let mut decoder = self.inner.lock().map_err(|_| invalid("decoder lock poisoned"))?;
            let decoded = if prefix { decoder.decode_prefix(&slot) } else { decoder.decode(&slot) };
            Ok(decoded.rows.into_iter().map(|r| NativeDecodeRow {
                text: r.decoded.text,
                frequency_hz: r.decoded.freq_hz as f64,
                snr_db: r.decoded.snr_db as f64,
                dt_seconds: r.decoded.dt_sec as f64,
                learned_callsigns: if self.mode == "FT8" || self.mode == "FT4" {
                    r.detail.info.get(..77)
                        .map(mfsk_core::msg::wsjt77::callsigns_in_message)
                        .unwrap_or_default()
                } else {
                    Vec::new()
                },
            }).collect())
        };
        let threads = self.threads.load(Ordering::Acquire);
        if threads == 0 { run() } else { decoder_pool(threads)?.install(run) }
    }

    /// 0 keeps the pinned native library's default parallel policy.
    /// An explicit 1..4 uses Rayon thread-pool install(), not a UI-only flag.
    #[napi]
    pub fn set_parallel_threads(&self, threads: u32) -> Result<()> {
        if self.mode != "FT8" && self.mode != "FT4" {
            return Err(invalid("parallel decoder tuning requires FT8 or FT4"));
        }
        if threads > 4 { return Err(invalid("decoder thread count must be 0..4")); }
        // Build before committing the setting so an OS allocation failure
        // leaves the old worker policy intact.
        if threads > 0 { decoder_pool(threads)?; }
        self.threads.store(threads, Ordering::Release);
        Ok(())
    }

    /// Implements exposed WSJT-style AP and synchronization controls using
    /// mfsk-core's real per-frame decoding strategy and search parameters.
    /// Called after set_ap_context once per staged decode invocation.
    #[napi]
    pub fn set_frame_options(
        &self, ap_mode: String, strategy: String,
        sync_min: Option<f64>, max_candidates: Option<u32>,
    ) -> Result<()> {
        if self.mode != "FT8" && self.mode != "FT4" {
            return Err(invalid("frame tuning requires FT8 or FT4"));
        }
        if !matches!(ap_mode.as_str(), "default" | "off" | "cq-only" | "full") {
            return Err(invalid("invalid AP policy"));
        }
        if !matches!(strategy.as_str(), "default" | "single" | "sic2" | "sic3" | "early") ||
            (self.mode == "FT4" && strategy == "early") {
            return Err(invalid("invalid frame decoding strategy"));
        }
        if let Some(sync) = sync_min {
            if !sync.is_finite() || !(0.5..=5.0).contains(&sync) {
                return Err(invalid("invalid synchronization threshold"));
            }
        }
        if let Some(n) = max_candidates {
            if !(10..=1000).contains(&n) {
                return Err(invalid("invalid max decoder candidates"));
            }
        }

        let mut d = self.inner.lock().map_err(|_| invalid("decoder lock poisoned"))?;
        let params = d.params_mut();
        let station_valid = !params.station.call.is_empty();
        let qso_valid = !params.qso.his_call.is_empty();
        params.ap = match ap_mode.as_str() {
            "off" => ApMode::Off,
            // AP type 1 is a CQ hypothesis independent of callsigns.
            "cq-only" => ApMode::CqOnly,
            "full" => if station_valid && qso_valid { ApMode::Full } else { ApMode::CqOnly },
            _ => params.ap,
        };
        match d.extras_mut() {
            AnyExtras::Ft8(e) => {
                e.tuning.sync_min = sync_min.map(|v| v as f32);
                e.tuning.max_cand = max_candidates.map(|v| v as usize);
                e.tuning.strategy = match strategy.as_str() {
                    "single" => Some(Ft8Strategy::SinglePass),
                    "sic2" => Some(Ft8Strategy::SicRounds(2)),
                    "sic3" => Some(Ft8Strategy::SicRounds(3)),
                    "early" => Some(Ft8Strategy::SicEarly),
                    _ => None,
                };
            },
            AnyExtras::Ft4(e) => {
                e.tuning.sync_min = sync_min.map(|v| v as f32);
                e.tuning.max_cand = max_candidates.map(|v| v as usize);
                e.tuning.strategy = match strategy.as_str() {
                    "single" => Some(Ft4Strategy::SinglePass),
                    "sic2" => Some(Ft4Strategy::SicRounds(2)),
                    "sic3" => Some(Ft4Strategy::SicRounds(3)),
                    _ => None,
                };
            },
            _ => return Err(invalid("unsupported frame tuning mode")),
        }
        Ok(())
    }

    /// Read back native frame configuration and the pool size of the last decode.
    /// Defaults mirror the pinned mfsk-core 0.17.0 frame.rs depth mapping.
    #[napi]
    pub fn frame_diagnostics(&self) -> Result<FrameDiagnostics> {
        let mut d = self.inner.lock().map_err(|_| invalid("decoder lock poisoned"))?;
        let depth = d.params().depth.ndepth();
        let ap = d.params().ap;
        let ap_mode = if ap == ApMode::Off || (self.mode == "FT4" && depth == 1) { "off" }
            else if ap == ApMode::CqOnly { "cq-only" } else { "full" };
        let (strategy, sync_min, max_candidates, osd) = match d.extras_mut() {
            AnyExtras::Ft8(e) => {
                let strategy = e.tuning.strategy.unwrap_or(if depth == 1 { Ft8Strategy::SicRounds(2) } else { Ft8Strategy::SicEarly });
                let name = match strategy { Ft8Strategy::SinglePass => "single".into(), Ft8Strategy::SicRounds(n) => format!("sic{n}"), Ft8Strategy::SicEarly => "early".into(), _ => "unknown".into() };
                (name, e.tuning.sync_min.unwrap_or(if depth == 3 { 1.3 } else { 2.1 }), e.tuning.max_cand.unwrap_or(1000), e.tuning.osd.unwrap_or(depth > 1))
            },
            AnyExtras::Ft4(e) => {
                let strategy = e.tuning.strategy.unwrap_or(if depth == 1 { Ft4Strategy::SinglePass } else { Ft4Strategy::SicRounds(3) });
                let name = match strategy { Ft4Strategy::SinglePass => "single".into(), Ft4Strategy::SicRounds(n) => format!("sic{n}"), _ => "unknown".into() };
                (name, e.tuning.sync_min.unwrap_or(1.18), e.tuning.max_cand.unwrap_or(200), e.tuning.osd.unwrap_or(depth == 3))
            },
            _ => return Err(invalid("frame diagnostics require FT8 or FT4")),
        };
        Ok(FrameDiagnostics { mode: self.mode.clone(), depth, threads: self.last_threads.load(Ordering::Acquire), ap_mode: ap_mode.into(), strategy, sync_min: f64::from(sync_min), max_candidates: max_candidates as u32, osd })
    }

    #[napi]
    pub fn set_q65_channel_options(&self, drift_bins: Option<u32>, fading_model: Option<String>, b90_ts: Option<f64>) -> Result<()> {
        use mfsk_core::fec::qra::FadingModel;
        if drift_bins.unwrap_or(0) > 50 { return Err(invalid("Q65 drift bins must be 0..50")); }
        let fading = match (fading_model.as_deref(), b90_ts) {
            (None, None) => None,
            (Some(model), Some(v)) if v.is_finite() && v > 0.0 && v <= f32::MAX as f64 => {
                let model = match model { "gaussian" => FadingModel::Gaussian, "lorentzian" => FadingModel::Lorentzian, _ => return Err(invalid("invalid Q65 fading model")) };
                Some((model, v as f32))
            },
            _ => return Err(invalid("Q65 fading requires model and positive B90*Ts")),
        };
        let mut d = self.inner.lock().map_err(|_| invalid("decoder lock poisoned"))?;
        if let AnyExtras::Q65(e) = d.extras_mut() {
            e.max_drift = drift_bins.unwrap_or(0);
            e.fading = fading;
            Ok(())
        } else { Err(invalid("Q65 channel tuning requires Q65")) }
    }

    #[napi]
    pub fn set_wspr_options(&self, cycles: Option<u32>, candidates: Option<u32>, osd_depth: Option<i32>, passes: Option<u32>) -> Result<()> {
        use mfsk_core::decoder::WsprOsd;
        if cycles.is_some_and(|v| !(1..=100000).contains(&v)) || candidates.is_some_and(|v| !(1..=1000).contains(&v))
            || osd_depth.is_some_and(|v| !(-1..=5).contains(&v)) || passes.is_some_and(|v| !(1..=3).contains(&v)) {
            return Err(invalid("invalid WSPR search tuning"));
        }
        let mut d = self.inner.lock().map_err(|_| invalid("decoder lock poisoned"))?;
        if let AnyExtras::Wspr(e) = d.extras_mut() {
            // None means the pinned core's depth-specific default, not a second host default.
            e.max_cycles_per_bit = cycles.map(u64::from);
            e.search.max_candidates = candidates.map(|v| v as usize);
            e.osd = osd_depth.map(|v| if v < 0 { WsprOsd::Off } else { WsprOsd::Wsprd(v as u8) });
            e.passes = passes.map(|v| v as u8);
            Ok(())
        } else { Err(invalid("WSPR tuning requires WSPR")) }
    }

    /// Override only Q65's real time-domain sync search and candidate gates.
    /// Omitted options keep the per-submode defaults (15/30/60/120/300 s).
    #[napi]
    pub fn set_q65_search_options(
        &self,
        time_tolerance_sec: Option<f64>,
        score_threshold: Option<f64>,
        max_candidates: Option<u32>,
    ) -> Result<()> {
        if !self.mode.starts_with("Q65-") {
            return Err(invalid("Q65 search options require a Q65 submode"));
        }
        if let Some(seconds) = time_tolerance_sec {
            if !seconds.is_finite() || !(1.0..=150.0).contains(&seconds) {
                return Err(invalid("invalid Q65 synchronization time tolerance"));
            }
        }
        if let Some(score) = score_threshold {
            if !score.is_finite() || !(0.01..=1.0).contains(&score) {
                return Err(invalid("invalid Q65 synchronization score threshold"));
            }
        }
        if let Some(count) = max_candidates {
            if !(1..=64).contains(&count) {
                return Err(invalid("invalid Q65 maximum candidates"));
            }
        }
        let mut decoder = self.inner.lock().map_err(|_| invalid("decoder lock poisoned"))?;
        if let AnyExtras::Q65(options) = decoder.extras_mut() {
            if let Some(seconds) = time_tolerance_sec {
                options.search.time_tolerance_early_sec = Some(seconds as f32);
                options.search.time_tolerance_late_sec = Some(seconds as f32);
            }
            if let Some(score) = score_threshold {
                options.search.score_threshold = Some(score as f32);
            }
            if let Some(count) = max_candidates {
                options.search.max_candidates = Some(count as usize);
            }
            Ok(())
        } else {
            Err(invalid("Q65 decoder extras unavailable"))
        }
    }

    #[napi]
    pub fn set_parameters(&self, depth: u32, averaging: bool, rx_hz: Option<f64>, tolerance_hz: Option<f64>) -> Result<()> {
        let depth = match depth {
            1 => Depth::Fast,
            2 => Depth::Normal,
            3 => Depth::Deep,
            _ => return Err(invalid("decode depth must be 1, 2 or 3")),
        };
        let mut d = self.inner.lock().map_err(|_| invalid("decoder lock poisoned"))?;
        let params = d.params_mut();
        params.depth = depth;
        params.averaging = averaging;
        if let Some(f) = rx_hz {
            let f = validate_audio_frequency(f)?;
            params.rx_freq_hz = Some(f);
            if self.mode == "WSPR" {
                params.band_hz = ((f - 110.0).max(100.0), (f + 110.0).min(5500.0));
            }
        }
        if let Some(t) = tolerance_hz {
            if !t.is_finite() || t <= 0.0 || t > 5000.0 {
                return Err(invalid("invalid frequency tolerance"));
            }
            params.tol_hz = Some(t as f32);
        }
        Ok(())
    }

    /// Affects Q65/JT65 emedelay only when the caller explicitly enables it.
    #[napi]
    pub fn set_eme_delay(&self, enabled: bool) -> Result<()> {
        self.inner.lock().map_err(|_| invalid("decoder lock poisoned"))?
            .params_mut().eme_delay = enabled;
        Ok(())
    }

    /// Transmit/QSO context is explicit and is cleared when absent by the host.
    /// This mirrors the station and QSO hypothesis fields of DecodeParams.
    #[napi]
    pub fn set_ap_context(
        &self,
        my_call: String, my_grid: String,
        dx_call: String, dx_grid: String,
        progress: u32, enabled: bool,
    ) -> Result<()> {
        use mfsk_core::decoder::{ApMode, QsoProgress, Station, QsoContext};
        let state = match progress {
            0 => QsoProgress::Calling,
            1 => QsoProgress::Replying,
            2 => QsoProgress::Report,
            3 => QsoProgress::RogerReport,
            4 => QsoProgress::Rogers,
            5 => QsoProgress::Signoff,
            _ => return Err(invalid("QSO progress must be between 0 and 5")),
        };
        let mut decoder = self.inner.lock().map_err(|_| invalid("decoder lock poisoned"))?;
        let params = decoder.params_mut();
        params.station = Station::new(&my_call, &my_grid);
        params.qso = QsoContext::new(&dx_call, &dx_grid, state);
        params.ap = if enabled { ApMode::Full } else { ApMode::Off };
        Ok(())
    }

    #[napi]
    pub fn clear(&self) -> Result<()> {
        self.inner.lock().map_err(|_| invalid("decoder lock poisoned"))?.clear();
        Ok(())
    }
}

/// A persistent continuous receiver: JTTY messages have stable identifiers
/// and are emitted on growing, completed, expired, and end-of-reception updates.
#[napi]
pub struct JttySession {
    inner: std::sync::Mutex<mfsk_core::jtty::rx::Stream>,
}

#[napi]
impl JttySession {
    #[napi(constructor)]
    pub fn new(audio_hz: f64, tolerance_hz: Option<f64>, raw_first: Option<bool>, sequential: Option<bool>, carry: Option<bool>) -> Result<Self> {
        let mut p = mfsk_core::jtty::rx::Params::default();
        p.f0_hz = validate_audio_frequency(audio_hz)?;
        if let Some(v) = tolerance_hz { if !v.is_finite() || !(1.0..=500.0).contains(&v) { return Err(invalid("invalid JTTY tolerance")); } p.ftol_hz = v as f32; }
        p.raw_first = raw_first.unwrap_or(p.raw_first);
        p.sequential = sequential.unwrap_or(p.sequential);
        p.carry = carry.unwrap_or(p.carry);
        let rx = mfsk_core::jtty::rx::Stream::new(Arc::new(mfsk_core::jtty::rx::Receiver::new()), p);
        Ok(Self { inner: std::sync::Mutex::new(rx) })
    }

    #[napi]
    pub fn push(&self, pcm_f32_le: Buffer) -> Result<Vec<NativeJttyUpdate>> {
        let audio = from_pcm(&pcm_f32_le)?;
        let pcm: Vec<i16> = audio.iter().map(|&s| (s * 32767.0).round().clamp(-32768.0,32767.0) as i16).collect();
        let mut updates = Vec::new();
        let mut guard = self.inner.lock().map_err(|_| invalid("JTTY receiver lock poisoned"))?;
        guard.push(&pcm, &mut |u| updates.push(jtty_update(u)));
        Ok(updates)
    }

    #[napi]
    pub fn finish(&self) -> Result<Vec<NativeJttyUpdate>> {
        let mut updates = Vec::new();
        self.inner.lock().map_err(|_| invalid("JTTY receiver lock poisoned"))?
            .finish(&mut |u| updates.push(jtty_update(u)));
        Ok(updates)
    }

    #[napi]
    pub fn reset(&self) -> Result<()> {
        self.inner.lock().map_err(|_| invalid("JTTY receiver lock poisoned"))?.reset();
        Ok(())
    }
}

fn jtty_update(u: mfsk_core::jtty::assemble::MessageUpdate) -> NativeJttyUpdate {
    use mfsk_core::jtty::assemble::UpdateKind;
    let state = match u.kind {
        UpdateKind::Growing => "growing",
        UpdateKind::Complete => "complete",
        UpdateKind::Expired => "expired",
        UpdateKind::ReceptionEnded => "reception-ended",
        _ => "reception-ended",
    };
    NativeJttyUpdate {
        id: u.id.to_string(), text: u.text, state: state.to_owned(),
        frequency_hz: u.f1_hz as f64, start_seconds: u.start_s,
        end_seconds: u.end_s, snr_db: u.snr_db as f64,
    }
}

/// Guarded adaptive MSK144 session equalizer training status.
#[napi(object)]
pub struct NativeMsk144EqualizerStatus {
    pub enabled: bool,
    pub trained: bool,
    pub training_frames: u32,
    pub residual_rms_rad: f64,
    pub coefficients: Vec<f64>,
}

/// MSK144 is an inherently sliding-window stream; the UI must not wait for
/// an FT-style complete decode window before publishing the ping.
#[napi]
pub struct Msk144Session {
    inner: std::sync::Mutex<mfsk_core::msk144::decode::Stream>,
}

#[napi]
impl Msk144Session {
    #[napi(constructor)]
    pub fn new(audio_hz: f64, tolerance_hz: f64, depth: Option<u32>) -> Result<Self> {
        let depth = match depth.unwrap_or(3) { 1 => Depth::Fast, 2 => Depth::Normal, 3 => Depth::Deep, _ => return Err(invalid("invalid MSK144 depth")) };
        let f = validate_audio_frequency(audio_hz)?;
        if !tolerance_hz.is_finite() || tolerance_hz <= 0.0 || tolerance_hz > 5000.0 {
            return Err(invalid("invalid MSK144 tolerance"));
        }
        Ok(Self {
            inner: std::sync::Mutex::new(
                mfsk_core::msk144::decode::Stream::new(f,tolerance_hz as f32,depth,None)
            ),
        })
    }

    #[napi]
    pub fn push(&self, pcm_f32_le: Buffer) -> Result<Vec<NativeDecodeRow>> {
        let audio = from_pcm(&pcm_f32_le)?;
        let pcm: Vec<i16> = audio.iter().map(|&s| (s * 32767.0).round().clamp(-32768.0,32767.0) as i16).collect();
        let mut rows = Vec::new();
        self.inner.lock().map_err(|_| invalid("MSK144 receiver lock poisoned"))?
            .push(&pcm, &mut |r| rows.push(NativeDecodeRow {
                text:r.message, frequency_hz:r.freq_hz as f64, snr_db:r.snr_db as f64,dt_seconds:r.t_s,
                learned_callsigns: Vec::new(),
            }));
        Ok(rows)
    }

    /// Only meaningful when a real DX callsign and positive user intent
    /// are supplied. No automatic training or cross-station coefficients.
    #[napi]
    pub fn configure_equalizer(&self, enabled: bool, dx_call: String) -> Result<()> {
        self.inner.lock().map_err(|_| invalid("MSK144 receiver lock poisoned"))?
            .configure_equalizer(enabled,&dx_call);
        Ok(())
    }

    #[napi]
    pub fn equalizer_status(&self) -> Result<NativeMsk144EqualizerStatus> {
        let s=self.inner.lock().map_err(|_| invalid("MSK144 receiver lock poisoned"))?
            .equalizer_status();
        Ok(NativeMsk144EqualizerStatus {
            enabled:s.enabled,trained:s.trained,training_frames:s.training_frames,
            residual_rms_rad:if s.residual_rms_rad.is_finite(){s.residual_rms_rad}else{-1.0},
            coefficients:s.coefficients.to_vec(),
        })
    }

    /// Optional 40 ms shorthand decode inside MSK144. Only accepted against
    /// an explicit known pair, never unidentified SWL hash guesses.
    #[napi]
    pub fn configure_shorthand(&self, enabled:bool, call1:String,call2:String)->Result<()> {
        self.inner.lock().map_err(|_| invalid("MSK144 receiver lock poisoned"))?
            .configure_shorthand(enabled,&call1,&call2);
        Ok(())
    }

    #[napi]
    pub fn new_period(&self) -> Result<()> {
        self.inner.lock().map_err(|_| invalid("MSK144 receiver lock poisoned"))?.new_period();
        Ok(())
    }

    #[napi]
    pub fn reset(&self) -> Result<()> {
        self.inner.lock().map_err(|_| invalid("MSK144 receiver lock poisoned"))?.reset();
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn supports_all_six_mode_families() {
        let m = supported_modes();
        for id in ["FT8", "FT4", "WSPR", "Q65-60B", "MSK144", "JTTY"] {
            assert!(m.iter().any(|s| s == id));
        }
    }

    #[test]
    fn ft8_parallel_ap_and_sync_controls_are_real_and_bounded() {
        let ft8=SlottedSession::new("FT8".into()).unwrap();
        assert!(ft8.set_parallel_threads(1).is_ok());
        assert!(ft8.set_parallel_threads(4).is_ok());
        assert!(ft8.set_parallel_threads(5).is_err());
        assert!(ft8.set_ap_context("K1ABC".into(),"FN42".into(),
          "K2ABC".into(),"FN32".into(),2,true).is_ok());
        assert!(ft8.set_frame_options("cq-only".into(),"sic3".into(),
          Some(1.3),Some(250)).is_ok());
        let d=ft8.inner.lock().unwrap();
        assert_eq!(d.params().ap,ApMode::CqOnly);
        drop(d);
        let effective = ft8.frame_diagnostics().unwrap();
        assert_eq!(effective.strategy, "sic3");
        assert_eq!(effective.max_candidates, 250);
        assert_eq!(effective.ap_mode, "cq-only");
        assert!(ft8.set_frame_options("off".into(),"invalid".into(),None,None).is_err());
        assert!(ft8.set_frame_options("full".into(),"early".into(),Some(0.1),None).is_err());
    }

    #[test]
    fn cq_only_needs_no_target_and_full_without_target_keeps_cq() {
        for mode in ["FT8", "FT4"] {
            let decoder = SlottedSession::new(mode.into()).unwrap();
            decoder.set_ap_context(String::new(), String::new(), String::new(), String::new(), 0, false).unwrap();
            for policy in ["cq-only", "full"] {
                decoder.set_frame_options(policy.into(), "default".into(), None, None).unwrap();
                assert_eq!(decoder.inner.lock().unwrap().params().ap, ApMode::CqOnly);
            }
        }
    }

    #[test]
    fn ft4_early_search_is_forbidden_and_q65_has_its_own_search_controls() {
        let ft4=SlottedSession::new("FT4".into()).unwrap();
        assert!(ft4.set_frame_options("default".into(),"early".into(),None,None).is_err());
        assert!(ft4.set_frame_options("default".into(),"sic2".into(),None,None).is_ok());
        let q65=SlottedSession::new("Q65-60B".into()).unwrap();
        assert!(q65.set_q65_search_options(Some(30.0),Some(0.05),Some(32)).is_ok());
        assert!(q65.set_q65_search_options(Some(0.0),None,None).is_err());
        assert!(q65.set_q65_search_options(None,Some(2.0),None).is_err());
        assert!(q65.set_q65_search_options(None,None,Some(65)).is_err());
        assert!(q65.set_parallel_threads(2).is_err());
    }

    #[test]
    fn native_mode_specific_tuning_is_stored_in_core_extras() {
        let q65 = SlottedSession::new("Q65-60B".into()).unwrap();
        q65.set_q65_channel_options(Some(5), None, None).unwrap();
        if let AnyExtras::Q65(e) = q65.inner.lock().unwrap().extras_mut() { assert_eq!(e.max_drift, 5); } else { panic!("Q65 extras unavailable"); }
        let wspr = SlottedSession::new("WSPR".into()).unwrap();
        wspr.set_wspr_options(Some(20000), Some(200), Some(4), Some(3)).unwrap();
        if let AnyExtras::Wspr(e) = wspr.inner.lock().unwrap().extras_mut() { assert_eq!(e.max_cycles_per_bit, Some(20000)); assert_eq!(e.search.max_candidates, Some(200)); assert_eq!(e.passes, Some(3)); } else { panic!("WSPR extras unavailable"); }
        wspr.set_wspr_options(None, None, None, None).unwrap();
        if let AnyExtras::Wspr(e) = wspr.inner.lock().unwrap().extras_mut() { assert_eq!(e.max_cycles_per_bit, None); assert_eq!(e.search.max_candidates, None); assert_eq!(e.passes, None); } else { panic!("WSPR extras unavailable"); }
        assert!(Msk144Session::new(1500.0, 200.0, Some(1)).is_ok());
        assert!(Msk144Session::new(1500.0, 200.0, Some(0)).is_err());
        assert!(JttySession::new(1500.0, Some(100.0), Some(true), Some(false), Some(true)).is_ok());
    }

    #[test]
    fn buffers_are_rejected_when_non_finite() {
        assert!(from_pcm(&Buffer::from(f32::NAN.to_le_bytes().to_vec())).is_err());
    }
}
