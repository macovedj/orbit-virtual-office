import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar, signal } from "./model";

type UseMediaArgs = {
  local: Avatar;
  peers: Avatar[];
  sendSignal: (target: string, data: unknown) => void;
  subscribeSignal: (
    listener: (from: string, data: unknown) => void,
  ) => () => void;
  notify: (message: string) => void;
};

export type PeerConnState = "connecting" | "connected" | "failed" | "disconnected";

type UseMediaResult = {
  mic: boolean;
  camera: boolean;
  sharing: boolean;
  toggleMic: () => void;
  toggleCamera: () => void;
  toggleShare: () => void;
  streams: Record<string, MediaStream>;
  localStream: MediaStream | null;
  peerStates: Record<string, PeerConnState>;
  hasTurn: boolean;
};

type WireSignal = {
  type: "webrtc";
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
};

type PeerState = {
  pc: RTCPeerConnection;
  polite: boolean;
  initiator: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  restarted: boolean;
  audioSender?: RTCRtpSender;
  videoSender?: RTCRtpSender;
  candidates: RTCIceCandidateInit[];
  tracks: Set<MediaStreamTrack>;
};

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      "stun:stun.cloudflare.com:3478",
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
    ],
  },
];

function stopTrack(track: MediaStreamTrack | null) {
  if (!track) return;
  try {
    track.stop();
  } catch {
    // ignore
  }
}

function mediaErrorMessage(action: string, error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") {
      return `${action} was blocked. Please allow permission in your browser.`;
    }
    if (error.name === "NotFoundError") {
      return `${action} failed because no suitable device was found.`;
    }
    if (error.name === "NotReadableError") {
      return `${action} failed because the device is already in use.`;
    }
    return `${action} failed: ${error.name}.`;
  }
  return `${action} failed.`;
}

function parseWireSignal(data: unknown): WireSignal | null {
  if (!data || typeof data !== "object") return null;
  const entry = data as Record<string, unknown>;
  const isWebRtc =
    entry.type === "webrtc" || "description" in entry || "candidate" in entry;
  if (!isWebRtc) return null;

  return {
    type: "webrtc",
    description: entry.description as RTCSessionDescriptionInit | undefined,
    candidate: entry.candidate as RTCIceCandidateInit | undefined,
  };
}

export function useMedia({
  local,
  peers,
  sendSignal,
  subscribeSignal,
  notify,
}: UseMediaArgs): UseMediaResult {
  const [mic, setMic] = useState(Boolean(local.mic));
  const [camera, setCamera] = useState(Boolean(local.camera));
  const [sharing, setSharing] = useState(Boolean(local.sharing));
  const [streams, setStreams] = useState<Record<string, MediaStream>>({});
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [peerStates, setPeerStates] = useState<Record<string, PeerConnState>>({});
  const [hasTurn, setHasTurn] = useState(false);
  const [rtcReady, setRtcReady] = useState(false);

  const rtcConfigRef = useRef<RTCConfiguration>({ iceServers: DEFAULT_ICE_SERVERS });
  const rtcReadyRef = useRef(false);
  const sendSignalRef = useRef(sendSignal);
  const notifyRef = useRef(notify);
  const localRef = useRef(local);
  const peersRef = useRef(peers);
  const micRef = useRef(mic);
  const cameraRef = useRef(camera);
  const sharingRef = useRef(sharing);

  const peersMapRef = useRef<Map<string, PeerState>>(new Map());
  const pendingSignalsRef = useRef<Map<string, WireSignal[]>>(new Map());

  const micTrackRef = useRef<MediaStreamTrack | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const shareTrackRef = useRef<MediaStreamTrack | null>(null);

  const mountedRef = useRef(true);
  const activeLocalIdRef = useRef(local.id);

  localRef.current = local;
  peersRef.current = peers;
  micRef.current = mic;
  cameraRef.current = camera;
  sharingRef.current = sharing;

  useEffect(() => {
    sendSignalRef.current = sendSignal;
  }, [sendSignal]);

  useEffect(() => {
    notifyRef.current = notify;
  }, [notify]);

  useEffect(() => {
    let cancelled = false;
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = window.setTimeout(() => controller?.abort(), 4000);
    fetch("/rtc-config", {
      cache: "no-store",
      signal: controller?.signal,
    })
      .then((res) =>
        res.ok && res.headers.get("content-type")?.includes("application/json")
          ? res.json()
          : null,
      )
      .then(
        (data: { iceServers?: RTCIceServer[]; hasTurn?: boolean } | null) => {
          if (
            cancelled ||
            !data ||
            !Array.isArray(data.iceServers) ||
            data.iceServers.length === 0
          ) {
            return;
          }
          rtcConfigRef.current = { iceServers: data.iceServers };
          setHasTurn(Boolean(data.hasTurn));
        },
      )
      .catch(() => {})
      .finally(() => {
        window.clearTimeout(timer);
        if (!cancelled) {
          rtcReadyRef.current = true;
          setRtcReady(true);
        }
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  const updateLocalPreview = useCallback(() => {
    if (typeof MediaStream === "undefined") return;
    const stream = new MediaStream();
    if (micTrackRef.current && micTrackRef.current.readyState === "live" && micRef.current) {
      stream.addTrack(micTrackRef.current);
    }

    const activeVideo =
      (sharingRef.current ? shareTrackRef.current : null) ??
      (cameraRef.current ? cameraTrackRef.current : null);
    if (activeVideo && activeVideo.readyState === "live") {
      stream.addTrack(activeVideo);
    }

    setLocalStream(stream.getTracks().length > 0 ? stream : null);
  }, []);

  const publishTracks = useCallback((peerId: string, state: PeerState) => {
    if (typeof MediaStream === "undefined") return;
    const liveTracks = Array.from(state.tracks).filter(
      (track) => track.readyState !== "ended",
    );
    setStreams((previous) => {
      if (liveTracks.length === 0) {
        if (!(peerId in previous)) return previous;
        const next = { ...previous };
        delete next[peerId];
        return next;
      }
      return { ...previous, [peerId]: new MediaStream(liveTracks) };
    });
  }, []);

  const syncPeerSenders = useCallback(async (peer: PeerState) => {
    const audioTrack =
      micTrackRef.current && micRef.current && micTrackRef.current.readyState === "live"
        ? micTrackRef.current
        : null;
    const videoTrack =
      (sharingRef.current && shareTrackRef.current?.readyState === "live"
        ? shareTrackRef.current
        : null) ??
      (cameraRef.current && cameraTrackRef.current?.readyState === "live"
        ? cameraTrackRef.current
        : null);

    await Promise.all([
      peer.audioSender?.replaceTrack(audioTrack).catch(() => {}) ?? Promise.resolve(),
      peer.videoSender?.replaceTrack(videoTrack).catch(() => {}) ?? Promise.resolve(),
    ]);
  }, []);

  const syncAllPeerSenders = useCallback(() => {
    for (const peer of peersMapRef.current.values()) {
      void syncPeerSenders(peer);
    }
  }, [syncPeerSenders]);

  const closePeer = useCallback((peerId: string) => {
    const state = peersMapRef.current.get(peerId);
    if (!state) return;

    state.pc.ontrack = null;
    state.pc.onicecandidate = null;
    state.pc.onnegotiationneeded = null;
    state.pc.oniceconnectionstatechange = null;
    state.pc.onconnectionstatechange = null;

    try {
      state.pc.close();
    } catch {
      // ignore
    }

    peersMapRef.current.delete(peerId);
    pendingSignalsRef.current.delete(peerId);

    setStreams((previous) => {
      if (!(peerId in previous)) return previous;
      const next = { ...previous };
      delete next[peerId];
      return next;
    });
    setPeerStates((previous) => {
      if (!(peerId in previous)) return previous;
      const next = { ...previous };
      delete next[peerId];
      return next;
    });
  }, []);

  const applySignal = useCallback(
    async (from: string, state: PeerState, wire: WireSignal) => {
      const { pc } = state;

      try {
        if (wire.description) {
          if (!state.initiator && wire.description.type === "offer") {
            state.ignoreOffer = false;
          } else {
            const readyForOffer =
              !state.makingOffer &&
              (pc.signalingState === "stable" ||
                state.isSettingRemoteAnswerPending);

            const offerCollision =
              wire.description.type === "offer" && !readyForOffer;

            state.ignoreOffer = !state.polite && offerCollision;
            if (state.ignoreOffer) return;
          }

          state.isSettingRemoteAnswerPending = wire.description.type === "answer";
          await pc.setRemoteDescription(wire.description);
          state.isSettingRemoteAnswerPending = false;

          for (const candidate of state.candidates.splice(0)) {
            await pc.addIceCandidate(candidate).catch(() => {});
          }

          if (wire.description.type === "offer") {
            for (const transceiver of pc.getTransceivers()) {
              transceiver.direction = "sendrecv";
              if (transceiver.receiver.track.kind === "audio") {
                state.audioSender = transceiver.sender;
              }
              if (transceiver.receiver.track.kind === "video") {
                state.videoSender = transceiver.sender;
              }
            }
            await syncPeerSenders(state);
            await pc.setLocalDescription();
            if (pc.localDescription) {
              sendSignalRef.current(from, {
                type: "webrtc",
                description: pc.localDescription.toJSON(),
              } satisfies WireSignal);
            }
          }
        } else if (wire.candidate && !state.ignoreOffer) {
          if (!pc.remoteDescription) {
            if (state.candidates.length < 48) {
              state.candidates.push(wire.candidate);
            }
          } else {
            await pc.addIceCandidate(wire.candidate).catch(() => {});
          }
        }
      } catch {
        closePeer(from);
      }
    },
    [closePeer, syncPeerSenders],
  );

  const createPeer = useCallback(
    (peerId: string) => {
      const existing = peersMapRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(rtcConfigRef.current);
      const initiator = localRef.current.id < peerId;
      const audioSender = initiator
        ? pc.addTransceiver("audio", { direction: "sendrecv" }).sender
        : undefined;
      const videoSender = initiator
        ? pc.addTransceiver("video", { direction: "sendrecv" }).sender
        : undefined;

      const state: PeerState = {
        pc,
        polite: !initiator,
        initiator,
        makingOffer: false,
        ignoreOffer: false,
        isSettingRemoteAnswerPending: false,
        restarted: false,
        audioSender,
        videoSender,
        candidates: [],
        tracks: new Set<MediaStreamTrack>(),
      };

      setPeerStates((prev) =>
        prev[peerId] === "connecting" ? prev : { ...prev, [peerId]: "connecting" },
      );

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        sendSignalRef.current(peerId, {
          type: "webrtc",
          candidate: event.candidate.toJSON(),
        } satisfies WireSignal);
      };

      pc.ontrack = (event) => {
        const track = event.track;
        state.tracks.add(track);
        publishTracks(peerId, state);

        track.onunmute = () => {
          if (peersMapRef.current.get(peerId) === state) {
            publishTracks(peerId, state);
          }
        };
        track.onended = () => {
          state.tracks.delete(track);
          if (peersMapRef.current.get(peerId) === state) {
            publishTracks(peerId, state);
          }
        };
      };

      const updateConnState = () => {
        if (peersMapRef.current.get(peerId) !== state) return;
        const ice = pc.iceConnectionState;
        const conn = pc.connectionState;
        let mapped: PeerConnState = "connecting";
        if (conn === "connected" || ice === "connected" || ice === "completed") {
          mapped = "connected";
        } else if (ice === "failed" || conn === "failed") {
          mapped = "failed";
        } else if (ice === "disconnected" || conn === "disconnected") {
          mapped = "disconnected";
        }
        setPeerStates((prev) =>
          prev[peerId] === mapped ? prev : { ...prev, [peerId]: mapped },
        );

        if (ice === "failed" && state.initiator && !state.restarted) {
          state.restarted = true;
          try {
            if (typeof pc.restartIce === "function") pc.restartIce();
            void (async () => {
              try {
                state.makingOffer = true;
                const offer = await pc.createOffer({ iceRestart: true });
                await pc.setLocalDescription(offer);
                if (pc.localDescription) {
                  sendSignalRef.current(peerId, {
                    type: "webrtc",
                    description: pc.localDescription.toJSON(),
                  } satisfies WireSignal);
                }
              } catch {
                // ignore
              } finally {
                state.makingOffer = false;
              }
            })();
          } catch {
            // ignore
          }
        }
      };

      pc.oniceconnectionstatechange = updateConnState;
      pc.onconnectionstatechange = updateConnState;

      pc.onnegotiationneeded = async () => {
        if (!state.initiator) return;
        try {
          state.makingOffer = true;
          await pc.setLocalDescription();
          if (!pc.localDescription) return;
          sendSignalRef.current(peerId, {
            type: "webrtc",
            description: pc.localDescription.toJSON(),
          } satisfies WireSignal);
        } catch {
          // ignore and let future negotiations retry
        } finally {
          state.makingOffer = false;
        }
      };

      peersMapRef.current.set(peerId, state);
      void syncPeerSenders(state);

      const queued = pendingSignalsRef.current.get(peerId);
      if (queued && queued.length > 0) {
        pendingSignalsRef.current.delete(peerId);
        void (async () => {
          for (const wire of queued) {
            if (peersMapRef.current.get(peerId) !== state) break;
            await applySignal(peerId, state, wire);
          }
        })();
      }

      return state;
    },
    [applySignal, publishTracks, syncPeerSenders],
  );

  const handleSignal = useCallback(
    async (from: string, data: unknown) => {
      if (from === localRef.current.id) return;
      const wire = parseWireSignal(data);
      if (!wire) return;

      let state = peersMapRef.current.get(from);
      if (!state) {
        if (!rtcReadyRef.current) {
          const queue = pendingSignalsRef.current.get(from) ?? [];
          if (queue.length < 32) {
            queue.push(wire);
            pendingSignalsRef.current.set(from, queue);
          }
          return;
        }
        const knownPeer = peersRef.current.find((p) => p.id === from);
        if (knownPeer && signal(localRef.current, knownPeer) > 0) {
          state = createPeer(from);
        } else {
          const queue = pendingSignalsRef.current.get(from) ?? [];
          if (queue.length < 32) {
            queue.push(wire);
            pendingSignalsRef.current.set(from, queue);
          }
          return;
        }
      }

      await applySignal(from, state, wire);
    },
    [applySignal, createPeer],
  );

  const ensureMicTrack = useCallback(async () => {
    if (micTrackRef.current && micTrackRef.current.readyState === "live") return true;
    if (!navigator.mediaDevices?.getUserMedia) {
      notifyRef.current("Microphone is not supported in this browser.");
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const nextTrack = stream.getAudioTracks()[0] ?? null;
      if (!nextTrack) {
        notifyRef.current("Microphone stream did not provide an audio track.");
        return false;
      }

      stopTrack(micTrackRef.current);
      micTrackRef.current = nextTrack;
      stream.getTracks().forEach((track) => {
        if (track !== nextTrack) stopTrack(track);
      });
      return true;
    } catch (error) {
      notifyRef.current(mediaErrorMessage("Microphone access", error));
      return false;
    }
  }, []);

  const ensureCameraTrack = useCallback(async () => {
    if (cameraTrackRef.current && cameraTrackRef.current.readyState === "live") {
      return true;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      notifyRef.current("Camera is not supported in this browser.");
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      const nextTrack = stream.getVideoTracks()[0] ?? null;
      if (!nextTrack) {
        notifyRef.current("Camera stream did not provide a video track.");
        return false;
      }

      stopTrack(cameraTrackRef.current);
      cameraTrackRef.current = nextTrack;
      stream.getTracks().forEach((track) => {
        if (track !== nextTrack) stopTrack(track);
      });
      return true;
    } catch (error) {
      notifyRef.current(mediaErrorMessage("Camera access", error));
      return false;
    }
  }, []);

  const ensureShareTrack = useCallback(async () => {
    if (shareTrackRef.current && shareTrackRef.current.readyState === "live") {
      return true;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      notifyRef.current("Screen sharing is not supported in this browser.");
      return false;
    }

    let stream: MediaStream;
    try {
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
      } catch (error) {
        const isConstraintError =
          (error instanceof DOMException && error.name === "OverconstrainedError") ||
          error instanceof TypeError;

        if (!isConstraintError) {
          throw error;
        }

        stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      }

      const nextTrack = stream.getVideoTracks()[0] ?? null;
      if (!nextTrack) {
        notifyRef.current("Screen share did not provide a video track.");
        return false;
      }

      stopTrack(shareTrackRef.current);
      shareTrackRef.current = nextTrack;
      nextTrack.onended = () => {
        if (!mountedRef.current) return;
        stopTrack(shareTrackRef.current);
        shareTrackRef.current = null;
        sharingRef.current = false;
        setSharing(false);
        updateLocalPreview();
        syncAllPeerSenders();
      };

      stream.getTracks().forEach((track) => {
        if (track !== nextTrack) stopTrack(track);
      });
      return true;
    } catch (error) {
      notifyRef.current(mediaErrorMessage("Screen sharing", error));
      return false;
    }
  }, [syncAllPeerSenders, updateLocalPreview]);

  const toggleMic = useCallback(async () => {
    if (micRef.current) {
      micRef.current = false;
      setMic(false);
      stopTrack(micTrackRef.current);
      micTrackRef.current = null;
      updateLocalPreview();
      syncAllPeerSenders();
      return;
    }

    const ok = await ensureMicTrack();
    if (!ok) {
      micRef.current = false;
      setMic(false);
      updateLocalPreview();
      syncAllPeerSenders();
      return;
    }

    micRef.current = true;
    setMic(true);
    updateLocalPreview();
    syncAllPeerSenders();
  }, [ensureMicTrack, syncAllPeerSenders, updateLocalPreview]);

  const toggleCamera = useCallback(async () => {
    if (cameraRef.current) {
      cameraRef.current = false;
      setCamera(false);
      stopTrack(cameraTrackRef.current);
      cameraTrackRef.current = null;
      updateLocalPreview();
      syncAllPeerSenders();
      return;
    }

    const ok = await ensureCameraTrack();
    if (!ok) {
      cameraRef.current = false;
      setCamera(false);
      updateLocalPreview();
      syncAllPeerSenders();
      return;
    }

    cameraRef.current = true;
    setCamera(true);
    updateLocalPreview();
    syncAllPeerSenders();
  }, [ensureCameraTrack, syncAllPeerSenders, updateLocalPreview]);

  const toggleShare = useCallback(async () => {
    if (sharingRef.current) {
      sharingRef.current = false;
      setSharing(false);
      stopTrack(shareTrackRef.current);
      shareTrackRef.current = null;
      updateLocalPreview();
      syncAllPeerSenders();
      return;
    }

    const ok = await ensureShareTrack();
    if (!ok) {
      sharingRef.current = false;
      setSharing(false);
      updateLocalPreview();
      syncAllPeerSenders();
      return;
    }

    sharingRef.current = true;
    setSharing(true);
    updateLocalPreview();
    syncAllPeerSenders();
  }, [ensureShareTrack, syncAllPeerSenders, updateLocalPreview]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (activeLocalIdRef.current === local.id) return;

    activeLocalIdRef.current = local.id;

    stopTrack(micTrackRef.current);
    stopTrack(cameraTrackRef.current);
    stopTrack(shareTrackRef.current);

    micTrackRef.current = null;
    cameraTrackRef.current = null;
    shareTrackRef.current = null;

    micRef.current = Boolean(local.mic);
    cameraRef.current = Boolean(local.camera);
    sharingRef.current = Boolean(local.sharing);
    setMic(micRef.current);
    setCamera(cameraRef.current);
    setSharing(sharingRef.current);

    for (const peerId of Array.from(peersMapRef.current.keys())) {
      closePeer(peerId);
    }

    pendingSignalsRef.current.clear();
    setStreams({});
    setPeerStates({});
    setLocalStream(null);
  }, [closePeer, local.camera, local.id, local.mic, local.sharing]);

  useEffect(() => {
    const unsubscribe = subscribeSignal((from, data) => {
      void handleSignal(from, data);
    });
    return () => {
      unsubscribe();
    };
  }, [handleSignal, subscribeSignal]);

  useEffect(() => {
    if (
      !rtcReady ||
      typeof RTCPeerConnection === "undefined" ||
      typeof MediaStream === "undefined"
    ) {
      return;
    }
    const visiblePeers = new Set<string>();
    for (const peer of peers) {
      if (peer.id === local.id) continue;
      if (signal(local, peer) <= 0) continue;
      visiblePeers.add(peer.id);
      createPeer(peer.id);
    }

    for (const peerId of Array.from(peersMapRef.current.keys())) {
      if (!visiblePeers.has(peerId)) {
        closePeer(peerId);
      }
    }
  }, [closePeer, createPeer, local, peers, rtcReady]);

  useEffect(() => {
    let cancelled = false;

    const hydrateEnabledTracks = async () => {
      if (mic && !micTrackRef.current) {
        const ok = await ensureMicTrack();
        if (!ok && !cancelled) {
          micRef.current = false;
          setMic(false);
        }
      }

      if (camera && !cameraTrackRef.current) {
        const ok = await ensureCameraTrack();
        if (!ok && !cancelled) {
          cameraRef.current = false;
          setCamera(false);
        }
      }

      if (sharing && !shareTrackRef.current) {
        const ok = await ensureShareTrack();
        if (!ok && !cancelled) {
          sharingRef.current = false;
          setSharing(false);
        }
      }

      if (!cancelled) {
        updateLocalPreview();
        syncAllPeerSenders();
      }
    };

    void hydrateEnabledTracks();

    return () => {
      cancelled = true;
    };
  }, [
    camera,
    ensureCameraTrack,
    ensureMicTrack,
    ensureShareTrack,
    mic,
    sharing,
    syncAllPeerSenders,
    updateLocalPreview,
  ]);

  useEffect(() => {
    return () => {
      stopTrack(micTrackRef.current);
      stopTrack(cameraTrackRef.current);
      stopTrack(shareTrackRef.current);
      micTrackRef.current = null;
      cameraTrackRef.current = null;
      shareTrackRef.current = null;
      for (const state of peersMapRef.current.values()) {
        state.pc.ontrack = null;
        state.pc.onicecandidate = null;
        state.pc.onnegotiationneeded = null;
        state.pc.oniceconnectionstatechange = null;
        state.pc.onconnectionstatechange = null;
        try {
          state.pc.close();
        } catch {
          // ignore
        }
      }
      peersMapRef.current.clear();
      pendingSignalsRef.current.clear();
    };
  }, []);

  return {
    mic,
    camera,
    sharing,
    toggleMic,
    toggleCamera,
    toggleShare,
    streams,
    localStream,
    peerStates,
    hasTurn,
  };
}
