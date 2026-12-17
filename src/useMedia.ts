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

type UseMediaResult = {
  mic: boolean;
  camera: boolean;
  sharing: boolean;
  toggleMic: () => void;
  toggleCamera: () => void;
  toggleShare: () => void;
  streams: Record<string, MediaStream>;
  localStream: MediaStream | null;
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
  audioSender?: RTCRtpSender;
  videoSender?: RTCRtpSender;
  candidates: RTCIceCandidateInit[];
};

const rtcConfig: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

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
  const isWebRtc = entry.type === "webrtc" || "description" in entry || "candidate" in entry;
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

  const sendSignalRef = useRef(sendSignal);
  const notifyRef = useRef(notify);
  const peersMapRef = useRef<Map<string, PeerState>>(new Map());

  const micTrackRef = useRef<MediaStreamTrack | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const shareTrackRef = useRef<MediaStreamTrack | null>(null);

  const mountedRef = useRef(true);
  const activeLocalIdRef = useRef(local.id);

  useEffect(() => {
    sendSignalRef.current = sendSignal;
  }, [sendSignal]);

  useEffect(() => {
    notifyRef.current = notify;
  }, [notify]);

  const updateLocalPreview = useCallback(() => {
    if (typeof MediaStream === 'undefined') return;
    const stream = new MediaStream();
    if (micTrackRef.current && micTrackRef.current.readyState === "live") {
      stream.addTrack(micTrackRef.current);
    }

    const activeVideo = shareTrackRef.current ?? cameraTrackRef.current;
    if (activeVideo && activeVideo.readyState === "live") {
      stream.addTrack(activeVideo);
    }

    setLocalStream(stream.getTracks().length > 0 ? stream : null);
  }, []);

  const syncPeerSenders = useCallback((peer: PeerState) => {
    const audioTrack = micTrackRef.current && mic ? micTrackRef.current : null;
    const videoTrack = shareTrackRef.current ?? (camera ? cameraTrackRef.current : null);

    void peer.audioSender?.replaceTrack(audioTrack ?? null).catch(() => {});
    void peer.videoSender?.replaceTrack(videoTrack ?? null).catch(() => {});
  }, [camera, mic]);

  const syncAllPeerSenders = useCallback(() => {
    for (const peer of peersMapRef.current.values()) {
      syncPeerSenders(peer);
    }
  }, [syncPeerSenders]);

  const closePeer = useCallback((peerId: string) => {
    const state = peersMapRef.current.get(peerId);
    if (!state) return;

    state.pc.ontrack = null;
    state.pc.onicecandidate = null;
    state.pc.onnegotiationneeded = null;

    try {
      state.pc.close();
    } catch {
      // ignore
    }

    peersMapRef.current.delete(peerId);
    setStreams((previous) => {
      if (!(peerId in previous)) return previous;
      const next = { ...previous };
      delete next[peerId];
      return next;
    });
  }, []);

  const createPeer = useCallback((peerId: string) => {
    if (peersMapRef.current.has(peerId)) {
      return peersMapRef.current.get(peerId)!;
    }

    const pc = new RTCPeerConnection(rtcConfig);
    const initiator = local.id < peerId;
    const audioSender = initiator ? pc.addTransceiver("audio", { direction: "sendrecv" }).sender : undefined;
    const videoSender = initiator ? pc.addTransceiver("video", { direction: "sendrecv" }).sender : undefined;
    const remoteStream = new MediaStream();
    const state: PeerState = {
      pc,
      polite: !initiator,
      initiator,
      makingOffer: false,
      ignoreOffer: false,
      isSettingRemoteAnswerPending: false,
      audioSender,
      videoSender,
      candidates: [],
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      sendSignalRef.current(peerId, {
        type: "webrtc",
        candidate: event.candidate.toJSON(),
      } satisfies WireSignal);
    };

    pc.ontrack = (event) => {
      remoteStream.addTrack(event.track);
      const stream = remoteStream;
      setStreams((previous) => {
        if (previous[peerId] === stream) return previous;
        return { ...previous, [peerId]: stream };
      });
    };

    pc.onnegotiationneeded = async () => {
      if (!state.initiator && !pc.remoteDescription) return;
      try {
        state.makingOffer = true;
        await pc.setLocalDescription();
        if (!pc.localDescription) return;
        sendSignalRef.current(peerId, {
          type: "webrtc",
          description: pc.localDescription,
        } satisfies WireSignal);
      } catch {
        // ignore and let future negotiations retry
      } finally {
        state.makingOffer = false;
      }
    };

    peersMapRef.current.set(peerId, state);
    syncPeerSenders(state);

    return state;
  }, [local.id, syncPeerSenders]);

  const handleSignal = useCallback(async (from: string, data: unknown) => {
    const wire = parseWireSignal(data);
    const state = peersMapRef.current.get(from);
    if (!wire || !state) return;
    const { pc } = state;

    try {
      if (wire.description) {
        const readyForOffer =
          !state.makingOffer &&
          (pc.signalingState === "stable" || state.isSettingRemoteAnswerPending);

        const offerCollision =
          wire.description.type === "offer" && !readyForOffer;

        state.ignoreOffer = !state.polite && offerCollision;
        if (state.ignoreOffer) return;

        state.isSettingRemoteAnswerPending = wire.description.type === "answer";
        await pc.setRemoteDescription(wire.description);
        state.isSettingRemoteAnswerPending = false;

        for (const candidate of state.candidates.splice(0)) {
          await pc.addIceCandidate(candidate).catch(() => {});
        }
        if (wire.description.type === "offer") {
          for (const transceiver of pc.getTransceivers()) {
            transceiver.direction = "sendrecv";
            if (transceiver.receiver.track.kind === "audio") state.audioSender = transceiver.sender;
            if (transceiver.receiver.track.kind === "video") state.videoSender = transceiver.sender;
          }
          syncPeerSenders(state);
          await pc.setLocalDescription();
          if (pc.localDescription) {
            sendSignalRef.current(from, {
              type: "webrtc",
              description: pc.localDescription,
            } satisfies WireSignal);
          }
        }
      } else if (wire.candidate && !state.ignoreOffer) {
        if (!pc.remoteDescription) {
          if (state.candidates.length < 48) state.candidates.push(wire.candidate);
        } else {
          await pc.addIceCandidate(wire.candidate).catch(() => {});
        }
      }
    } catch {
      closePeer(from);
    }
  }, [closePeer, syncPeerSenders]);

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
    if (cameraTrackRef.current && cameraTrackRef.current.readyState === "live") return true;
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
    if (shareTrackRef.current && shareTrackRef.current.readyState === "live") return true;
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
    if (mic) {
      setMic(false);
      stopTrack(micTrackRef.current);
      micTrackRef.current = null;
      updateLocalPreview();
      syncAllPeerSenders();
      return;
    }

    const ok = await ensureMicTrack();
    if (!ok) {
      setMic(false);
      updateLocalPreview();
      syncAllPeerSenders();
      return;
    }

    setMic(true);
    updateLocalPreview();
    syncAllPeerSenders();
  }, [ensureMicTrack, mic, syncAllPeerSenders, updateLocalPreview]);

  const toggleCamera = useCallback(async () => {
    if (camera) {
      setCamera(false);
      stopTrack(cameraTrackRef.current);
      cameraTrackRef.current = null;
      updateLocalPreview();
      syncAllPeerSenders();
      return;
    }

    const ok = await ensureCameraTrack();
    if (!ok) {
      setCamera(false);
      updateLocalPreview();
      syncAllPeerSenders();
      return;
    }

    setCamera(true);
    updateLocalPreview();
    syncAllPeerSenders();
  }, [camera, ensureCameraTrack, syncAllPeerSenders, updateLocalPreview]);

  const toggleShare = useCallback(async () => {
    if (sharing) {
      setSharing(false);
      stopTrack(shareTrackRef.current);
      shareTrackRef.current = null;
      updateLocalPreview();
      syncAllPeerSenders();
      return;
    }

    const ok = await ensureShareTrack();
    if (!ok) {
      setSharing(false);
      updateLocalPreview();
      syncAllPeerSenders();
      return;
    }

    setSharing(true);
    updateLocalPreview();
    syncAllPeerSenders();
  }, [ensureShareTrack, sharing, syncAllPeerSenders, updateLocalPreview]);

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

    setMic(Boolean(local.mic));
    setCamera(Boolean(local.camera));
    setSharing(Boolean(local.sharing));

    for (const peerId of Array.from(peersMapRef.current.keys())) {
      closePeer(peerId);
    }

    setStreams({});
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
    if (typeof RTCPeerConnection === 'undefined' || typeof MediaStream === 'undefined') return;
    const visiblePeers = new Set<string>();
    for (const peer of peers) {
      if (peer.id === local.id) continue;
      if (signal(local, peer) <= 0) continue;
      visiblePeers.add(peer.id);
      createPeer(peer.id);
    }

    for (const peerId of peersMapRef.current.keys()) {
      if (!visiblePeers.has(peerId)) {
        closePeer(peerId);
      }
    }
  }, [closePeer, createPeer, local, peers]);

  useEffect(() => {
    let cancelled = false;

    const hydrateEnabledTracks = async () => {
      if (mic && !micTrackRef.current) {
        const ok = await ensureMicTrack();
        if (!ok && !cancelled) setMic(false);
      }

      if (camera && !cameraTrackRef.current) {
        const ok = await ensureCameraTrack();
        if (!ok && !cancelled) setCamera(false);
      }

      if (sharing && !shareTrackRef.current) {
        const ok = await ensureShareTrack();
        if (!ok && !cancelled) setSharing(false);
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
        try {
          state.pc.close();
        } catch {
          // ignore
        }
      }
      peersMapRef.current.clear();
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
  };
}
