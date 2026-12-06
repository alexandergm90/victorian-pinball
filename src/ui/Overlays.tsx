import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { REWARDS, targetForRound, type RewardId } from '../game/progression';
import { COMPONENT_TYPES } from '../game/types';
import { DEFS } from '../game/defs';
import { C } from '../render/paint';
import { useGame } from '../state/store';
import { audio } from '../audio/audio';
import { BrassButton, ComponentIcon, FONT, WoodPanel, text } from './Panels';

function fmt(n: number) {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function Backdrop({ children }: { children: React.ReactNode }) {
  return <View style={styles.backdrop}>{children}</View>;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={[text.body, { textAlign: 'left', flex: 1 }]}>{label}</Text>
      <Text style={[text.body, { fontFamily: FONT.bold, color: C.brassLight }]}>{value}</Text>
    </View>
  );
}

function Toggle({ label, value, onPress }: { label: string; value: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        audio.play('switch');
        onPress();
      }}
      style={styles.row}
    >
      <Text style={[text.body, { textAlign: 'left', flex: 1 }]}>{label}</Text>
      <View style={[styles.switchTrack, value && { backgroundColor: '#1f5a45' }]}>
        <View style={[styles.switchKnob, value && { alignSelf: 'flex-end' }]} />
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------

export function PauseOverlay({ onDebugSpawn }: { onDebugSpawn: () => void }) {
  const settings = useGame((s) => s.settings);
  const phase = useGame((s) => s.phase);
  const st = useGame.getState();
  return (
    <Backdrop>
      <WoodPanel style={styles.card}>
        <Text style={text.title}>Paused</Text>
        <View style={{ height: 12 }} />
        <Toggle label="Sound" value={settings.sound} onPress={() => st.toggleSetting('sound')} />
        <Toggle label="Haptics" value={settings.haptics} onPress={() => st.toggleSetting('haptics')} />
        <View style={{ height: 14 }} />
        <BrassButton label="Resume" variant="red" onPress={() => st.setPaused(false)} />
        <View style={{ height: 10 }} />
        <BrassButton label="Records" small onPress={() => st.setShowRecords(true)} />
        <View style={{ height: 10 }} />
        <BrassButton
          label="Abandon Run"
          small
          variant="dark"
          onPress={() => {
            st.newRun();
          }}
        />
        {__DEV__ && (
          <View style={styles.debug}>
            <Text style={[text.small, { color: C.mint, marginBottom: 6 }]}>Debug</Text>
            <Toggle label="Show collision shapes" value={settings.showColliders} onPress={() => st.toggleSetting('showColliders')} />
            <View style={styles.debugRow}>
              <BrassButton label="Spawn marble" small style={styles.debugBtn} onPress={() => { onDebugSpawn(); st.setPaused(false); }} />
              <BrassButton label="Grant parts" small style={styles.debugBtn} onPress={() => st.grantAll()} />
            </View>
            <View style={styles.debugRow}>
              <BrassButton
                label="Reset board"
                small
                style={styles.debugBtn}
                onPress={() => {
                  if (phase === 'build') st.resetBoard();
                }}
              />
              <BrassButton
                label="Win round"
                small
                style={styles.debugBtn}
                onPress={() => {
                  if (phase !== 'running') return;
                  st.setPaused(false);
                  st.finishRound({ score: targetForRound(st.run.round), bestCombo: 0, longestMarbleLife: 0, marblesReleased: 0, duration: 0 });
                }}
              />
            </View>
          </View>
        )}
      </WoodPanel>
    </Backdrop>
  );
}

export function RoundOverOverlay() {
  const last = useGame((s) => s.lastRound);
  const runScore = useGame((s) => s.run.runScore);
  if (!last) return null;
  return (
    <Backdrop>
      <WoodPanel style={styles.card}>
        <Text style={text.heading}>Round {last.round}</Text>
        <Text style={text.title}>Machine Approved!</Text>
        <View style={{ height: 10 }} />
        <Text style={text.number}>{fmt(last.score)}</Text>
        <Text style={text.small}>Goal {fmt(last.target)}</Text>
        <View style={{ height: 12 }} />
        <Row label="Best combo" value={`${last.stats.bestCombo}`} />
        <Row label="Longest marble life" value={`${last.stats.longestMarbleLife.toFixed(1)}s`} />
        <Row label="Run total" value={fmt(runScore)} />
        {last.newRecords.length > 0 && <Text style={[text.small, { color: C.mint, marginTop: 6 }]}>New record: {last.newRecords.join(', ')}</Text>}
        <View style={{ height: 16 }} />
        <BrassButton label="Open the Parts Drawer" variant="red" onPress={() => useGame.getState().continueAfterRound()} />
      </WoodPanel>
    </Backdrop>
  );
}

export function RewardOverlay() {
  const run = useGame((s) => s.run);
  const choose = (id: RewardId) => {
    audio.play('wood');
    audio.haptic('medium');
    useGame.getState().chooseReward(id);
  };
  return (
    <Backdrop>
      <WoodPanel style={[styles.card, { paddingHorizontal: 16 }]} felt={false}>
        <Text style={text.title}>The Parts Drawer</Text>
        <Text style={text.small}>Choose one addition for round {run.round + 1}</Text>
        <View style={{ height: 12 }} />
        {run.pendingRewards.map((id) => {
          const r = REWARDS[id];
          return (
            <Pressable key={id} onPress={() => choose(id)} style={({ pressed }) => [styles.reward, pressed && { transform: [{ translateY: 2 }], borderColor: C.mint }]}>
              <ComponentIcon icon={r.icon} size={62} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={styles.nameplate}>
                  <Text style={styles.nameplateText}>{r.title}</Text>
                </View>
                <Text style={[text.body, { textAlign: 'left', fontSize: 14, marginTop: 4 }]}>{r.text}</Text>
              </View>
            </Pressable>
          );
        })}
      </WoodPanel>
    </Backdrop>
  );
}

export function GameOverOverlay() {
  const last = useGame((s) => s.lastRound);
  const run = useGame((s) => s.run);
  const records = useGame((s) => s.records);
  return (
    <Backdrop>
      <WoodPanel style={styles.card}>
        <Text style={text.heading}>The machine falls silent</Text>
        <Text style={text.title}>Run Complete</Text>
        <View style={{ height: 10 }} />
        {last && (
          <Text style={text.body}>
            Round {last.round}: {fmt(last.score)} of {fmt(last.target)}
          </Text>
        )}
        <View style={{ height: 10 }} />
        <Row label="Rounds cleared" value={`${run.round - 1}`} />
        <Row label="Run score" value={fmt(run.runScore)} />
        <Row label="Best combo this run" value={`${run.bestComboThisRun}`} />
        <Row label="Highest round ever" value={`${records.highestRound}`} />
        <Row label="Best run score" value={fmt(records.bestRunScore)} />
        {last && last.newRecords.length > 0 && <Text style={[text.small, { color: C.mint, marginTop: 6 }]}>New record: {last.newRecords.join(', ')}</Text>}
        <View style={{ height: 16 }} />
        <BrassButton label="Build a New Machine" variant="red" onPress={() => useGame.getState().newRun()} />
        <View style={{ height: 10 }} />
        <BrassButton label="Records" small onPress={() => useGame.getState().setShowRecords(true)} />
      </WoodPanel>
    </Backdrop>
  );
}

export function RecordsOverlay() {
  const r = useGame((s) => s.records);
  return (
    <Backdrop>
      <WoodPanel style={[styles.card, { maxHeight: '88%' }]}>
        <ScrollView contentContainerStyle={{ alignItems: 'stretch' }}>
          <Text style={text.title}>Records</Text>
          <View style={{ height: 10 }} />
          <Row label="Highest round" value={`${r.highestRound}`} />
          <Row label="Best run score" value={fmt(r.bestRunScore)} />
          <Row label="Best single round" value={fmt(r.bestRoundScore)} />
          <Row label="Longest combo" value={`${r.longestCombo}`} />
          <Row label="Longest marble life" value={`${r.longestMarbleLife.toFixed(1)}s`} />
          <Row label="Marbles released" value={fmt(r.totalMarbles)} />
          <Row label="Runs played" value={`${r.runsPlayed}`} />
          <View style={{ height: 12 }} />
          <Text style={text.heading}>Discovered parts</Text>
          <View style={styles.discovered}>
            {COMPONENT_TYPES.map((t) => {
              const known = r.discovered.includes(t);
              return (
                <View key={t} style={[styles.discItem, !known && { opacity: 0.25 }]}>
                  <ComponentIcon icon={t} size={44} />
                  <Text style={[text.small, { fontSize: 11 }]}>{known ? DEFS[t].name.split(' ').pop() : '?'}</Text>
                </View>
              );
            })}
          </View>
          <View style={{ height: 12 }} />
          <BrassButton label="Close" variant="red" onPress={() => useGame.getState().setShowRecords(false)} />
        </ScrollView>
      </WoodPanel>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(8,4,2,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    paddingHorizontal: 26,
    paddingVertical: 26,
    alignItems: 'stretch',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(199,150,47,0.35)',
  },
  switchTrack: {
    width: 46,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#3a1d0c',
    borderWidth: 2,
    borderColor: C.brass,
    padding: 2,
  },
  switchKnob: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: C.brassLight,
  },
  reward: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    marginVertical: 5,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: C.brass,
    backgroundColor: 'rgba(20,10,4,0.55)',
  },
  nameplate: {
    alignSelf: 'flex-start',
    backgroundColor: C.burgundy,
    borderColor: C.brassLight,
    borderWidth: 1.5,
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  nameplateText: { fontFamily: FONT.display, fontSize: 15, color: C.cream },
  debug: {
    marginTop: 16,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(93,255,181,0.4)',
  },
  debugRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  debugBtn: { minWidth: 0, flex: 1, marginHorizontal: 3 },
  discovered: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 },
  discItem: { width: 66, alignItems: 'center', marginVertical: 4 },
});
