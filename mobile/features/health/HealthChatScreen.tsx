import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';

type ChatRole = 'user' | 'assistant';
type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
};

type HealthChatScreenProps = {
  /** Pass the authenticated Supabase user's ID from the existing app shell. */
  userId: string;
  /** The main developer can connect this to the app's existing tab/back flow. */
  onBack?: () => void;
};

const MAX_HISTORY_MESSAGES = 16;
const STORAGE_PREFIX = 'memorymate:health-chat:v1:';
const COLORS = {
  blue: '#1676B8',
  navy: '#173B59',
  background: '#F5F8FB',
  white: '#FFFFFF',
  text: '#263B4D',
  muted: '#718496',
  border: '#E4EBF1',
  paleBlue: '#E8F3FA',
  paleGreen: '#EAF6F0',
};

const starterPrompts = [
  'What questions should I ask at my next doctor visit?',
  'Explain a common health term in simple language.',
  'How can I build a healthier sleep routine?',
];

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function HealthChatScreen({ userId, onBack }: HealthChatScreenProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadedStorageKey, setLoadedStorageKey] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  const storageKey = `${STORAGE_PREFIX}${userId}`;
  const historyReady = loadedStorageKey === storageKey;

  useEffect(() => {
    let active = true;
    setLoadedStorageKey(null);
    setMessages([]);
    AsyncStorage.getItem(storageKey)
      .then((stored) => {
        if (!active) return;
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) setMessages(parsed);
        }
      })
      .catch(() => {
        if (active) setMessages([]);
      })
      .finally(() => {
        if (active) setLoadedStorageKey(storageKey);
      });
    return () => {
      active = false;
    };
  }, [storageKey]);

  useEffect(() => {
    if (!historyReady) return;
    AsyncStorage.setItem(storageKey, JSON.stringify(messages)).catch(() => {
      // The chat remains usable if local history storage is unavailable.
    });
  }, [messages, historyReady, storageKey]);

  useEffect(() => {
    const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(timer);
  }, [messages, loading]);

  async function sendMessage(text = draft) {
    const content = text.trim();
    if (!content || loading || !historyReady) return;

    const userMessage: ChatMessage = {
      id: makeId(),
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setDraft('');
    setLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke('health-chat', {
        body: {
          messages: nextMessages.slice(-MAX_HISTORY_MESSAGES).map(({ role, content: message }) => ({
            role,
            content: message,
          })),
        },
      });

      if (error) throw new Error(error.message || 'The health assistant could not respond.');
      if (!data || typeof data.reply !== 'string' || !data.reply.trim()) {
        throw new Error('The health assistant returned an empty response. Please try again.');
      }

      const assistantMessage: ChatMessage = {
        id: makeId(),
        role: 'assistant',
        content: data.reply.trim(),
        createdAt: new Date().toISOString(),
      };
      setMessages((current) => [...current, assistantMessage]);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Something went wrong.';
      const assistantMessage: ChatMessage = {
        id: makeId(),
        role: 'assistant',
        content: `I couldn't connect just now. ${message} Please try again in a moment. If this is an emergency, contact local emergency services now rather than waiting for this chat.`,
        createdAt: new Date().toISOString(),
      };
      setMessages((current) => [...current, assistantMessage]);
    } finally {
      setLoading(false);
    }
  }

  async function clearHistory() {
    setMessages([]);
    try {
      await AsyncStorage.removeItem(storageKey);
    } catch {
      // Clearing the in-memory conversation still works.
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
    >
      <View style={styles.header}>
        <View style={styles.headerTop}>
          {onBack ? (
            <Pressable accessibilityRole="button" onPress={onBack} style={styles.backButton}>
              <Text style={styles.backText}>‹</Text>
            </Pressable>
          ) : <View style={styles.backSpacer} />}
          <View style={styles.avatar}><Text style={styles.avatarText}>✚</Text></View>
          <View style={styles.headerCopy}>
            <Text style={styles.headerTitle}>Health assistant</Text>
            <Text style={styles.onlineLabel}>General health information</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={clearHistory} style={styles.clearButton}>
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.messages}
        contentContainerStyle={styles.messageContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>A helpful guide, not a doctor</Text>
          <Text style={styles.noticeText}>
            This assistant can explain general health information and help you prepare questions.
            It cannot diagnose, prescribe, or change medication instructions.
          </Text>
        </View>

        {!historyReady ? (
          <ActivityIndicator color={COLORS.blue} style={{ marginTop: 28 }} />
        ) : messages.length === 0 ? (
          <View style={styles.welcome}>
            <Text style={styles.welcomeTitle}>How can I help?</Text>
            <Text style={styles.welcomeText}>
              Ask a general health question. Avoid sharing passwords, contact details, or other
              information that identifies you.
            </Text>
            {starterPrompts.map((prompt) => (
              <Pressable
                key={prompt}
                accessibilityRole="button"
                onPress={() => sendMessage(prompt)}
                style={styles.prompt}
              >
                <Text style={styles.promptText}>{prompt}</Text>
                <Text style={styles.promptArrow}>›</Text>
              </Pressable>
            ))}
          </View>
        ) : messages.map((message) => (
          <View
            key={message.id}
            style={[
              styles.messageRow,
              message.role === 'user' ? styles.userRow : styles.assistantRow,
            ]}
          >
            <View style={[
              styles.bubble,
              message.role === 'user' ? styles.userBubble : styles.assistantBubble,
            ]}>
              <Text style={[
                styles.messageText,
                message.role === 'user' && styles.userMessageText,
              ]}>{message.content}</Text>
              <Text style={[
                styles.timestamp,
                message.role === 'user' && styles.userTimestamp,
              ]}>
                {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
          </View>
        ))}

        {loading && (
          <View style={[styles.messageRow, styles.assistantRow]}>
            <View style={[styles.bubble, styles.assistantBubble, styles.typingBubble]}>
              <ActivityIndicator size="small" color={COLORS.blue} />
              <Text style={styles.typingText}>Thinking…</Text>
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.composerArea}>
        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Ask a health question…"
            placeholderTextColor="#8A9AA8"
            multiline
            maxLength={2000}
            editable={!loading && historyReady}
            style={styles.input}
            accessibilityLabel="Message the health assistant"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send message"
            disabled={!draft.trim() || loading || !historyReady}
            onPress={() => sendMessage()}
            style={[styles.sendButton, (!draft.trim() || loading) && styles.sendDisabled]}
          >
            <Text style={styles.sendText}>↑</Text>
          </Pressable>
        </View>
        <Text style={styles.footerNote}>For urgent symptoms, seek immediate in-person help.</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  header: {
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backButton: { width: 30, height: 38, justifyContent: 'center' },
  backText: { color: COLORS.blue, fontSize: 34, lineHeight: 36 },
  backSpacer: { width: 30 },
  avatar: {
    width: 40, height: 40, borderRadius: 14, backgroundColor: COLORS.paleBlue,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: COLORS.blue, fontSize: 22, fontWeight: '800' },
  headerCopy: { flex: 1 },
  headerTitle: { color: COLORS.navy, fontSize: 17, fontWeight: '800' },
  onlineLabel: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  clearButton: { paddingHorizontal: 10, paddingVertical: 8 },
  clearText: { color: COLORS.blue, fontSize: 12, fontWeight: '800' },
  messages: { flex: 1 },
  messageContent: { padding: 16, paddingBottom: 24 },
  notice: {
    backgroundColor: COLORS.paleGreen, borderRadius: 13, padding: 13,
    marginBottom: 20, borderWidth: 1, borderColor: '#D8EDE2',
  },
  noticeTitle: { color: '#246448', fontSize: 12, fontWeight: '800', marginBottom: 4 },
  noticeText: { color: '#3D6654', fontSize: 12, lineHeight: 18 },
  welcome: { paddingTop: 8 },
  welcomeTitle: { color: COLORS.navy, fontSize: 23, fontWeight: '800', marginBottom: 7 },
  welcomeText: { color: COLORS.muted, fontSize: 13, lineHeight: 20, marginBottom: 18 },
  prompt: {
    backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: 12, padding: 14, marginBottom: 9, flexDirection: 'row',
    alignItems: 'center', gap: 10,
  },
  promptText: { color: COLORS.text, fontSize: 13, lineHeight: 19, flex: 1 },
  promptArrow: { color: COLORS.blue, fontSize: 22 },
  messageRow: { flexDirection: 'row', marginBottom: 12 },
  userRow: { justifyContent: 'flex-end' },
  assistantRow: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '88%', borderRadius: 16, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 8 },
  userBubble: { backgroundColor: COLORS.blue, borderBottomRightRadius: 5 },
  assistantBubble: {
    backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border,
    borderBottomLeftRadius: 5,
  },
  messageText: { color: COLORS.text, fontSize: 14, lineHeight: 21 },
  userMessageText: { color: COLORS.white },
  timestamp: { color: COLORS.muted, fontSize: 10, textAlign: 'right', marginTop: 5 },
  userTimestamp: { color: '#D7EAF7' },
  typingBubble: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  typingText: { color: COLORS.muted, fontSize: 12 },
  composerArea: {
    backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.border,
    paddingHorizontal: 12, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 18 : 10,
  },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', backgroundColor: COLORS.background,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, padding: 6,
  },
  input: {
    flex: 1, minHeight: 42, maxHeight: 110, paddingHorizontal: 10, paddingTop: 10,
    paddingBottom: 8, color: COLORS.text, fontSize: 14,
  },
  sendButton: {
    width: 38, height: 38, borderRadius: 13, backgroundColor: COLORS.blue,
    alignItems: 'center', justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.4 },
  sendText: { color: COLORS.white, fontSize: 22, fontWeight: '800', marginTop: -2 },
  footerNote: { color: COLORS.muted, fontSize: 10, textAlign: 'center', marginTop: 7 },
});
