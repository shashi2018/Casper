import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

export type OrbState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'error'
  | 'disconnected';

interface CasperState {
  orbState: OrbState;
  transcript: string;
  sessionUid: string | null;
}

interface CasperActions {
  setOrbState: (state: OrbState) => void;
  setTranscript: (text: string) => void;
  setSessionUid: (uid: string | null) => void;
  reset: () => void;
}

const initialState: CasperState = {
  orbState: 'idle',
  transcript: '',
  sessionUid: null,
};

export const useCasperStore = create<CasperState & CasperActions>()(
  subscribeWithSelector((set) => ({
    ...initialState,
    setOrbState: (state) => set({ orbState: state }),
    setTranscript: (text) => set({ transcript: text }),
    setSessionUid: (uid) => set({ sessionUid: uid }),
    reset: () => set(initialState),
  }))
);
