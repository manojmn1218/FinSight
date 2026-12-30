import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot, Send, Trash2, ShieldCheck, ChevronDown, Loader2, HelpCircle } from 'lucide-react';
import { api } from '../services/api';
import { useFinance } from '../context/FinanceContext';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  provider?: string;
  isOutOfScope?: boolean;
}

const SUGGESTED_PROMPTS = [
  'What is my current balance?',
  'How do I upload a statement?',
  'What are my savings goals?',
  'What features are in Wealth?',
  'How is my budget health calculated?',
];

const formatChatTime = (ts: string): string => {
  const parsed = new Date(ts);
  if (!Number.isNaN(parsed.getTime()) && ts.includes('T')) {
    return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return ts;
};

export default function FinSightChatbot() {
  const { data } = useFinance();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [storageLabel, setStorageLabel] = useState<string>('Redis Memory');
  const [storageConnected, setStorageConnected] = useState<boolean>(false);
  const hydratedEmailRef = useRef<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    return [
      {
        id: 'welcome-1',
        role: 'assistant',
        text: `Hello ${data.userName || 'there'}! Ask me about your account balance, recent transactions, spending categories, or savings goals. I can also help you with FinSight features.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        provider: 'FinSight Assistant',
      },
    ];
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    const onToggle = () => setIsOpen(prev => !prev);
    window.addEventListener('finsight:toggle-chatbot', onToggle);
    return () => window.removeEventListener('finsight:toggle-chatbot', onToggle);
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('finsight:chatbot-state', { detail: { isOpen } }));
    if (isOpen) {
      scrollToBottom();
      setTimeout(() => inputRef.current?.focus(), 150);

      const userKey = data.userEmail || 'guest';
      if (hydratedEmailRef.current !== userKey) {
        hydratedEmailRef.current = userKey;
        api.getChatbotHistory()
          .then(res => {
            if (res.storage) {
              setStorageConnected(res.storage.connected);
              setStorageLabel(res.storage.connected ? 'Redis Active' : 'Local Chat DB');
            }
            if (Array.isArray(res.messages) && res.messages.length > 0) {
              setMessages(
                res.messages.map(m => ({
                  ...m,
                  timestamp: formatChatTime(m.timestamp),
                }))
              );
            }
          })
          .catch(() => {
            setStorageConnected(false);
            setStorageLabel('Session Memory');
          });
      }
    }
  }, [isOpen, messages, data.userEmail]);

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend || input).trim();
    if (!query || loading) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const history = messages.slice(-6).map(m => ({
        role: m.role,
        text: m.text,
      }));

      const res = await api.sendChatbotMessage(query, history);

      if (res.storage) {
        setStorageConnected(res.storage.connected);
        setStorageLabel(res.storage.connected ? 'Redis Active' : 'Local Chat DB');
      }

      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        text: res.reply || "Ask about your balances, recent transactions, or savings goals.",
        timestamp: formatChatTime(res.timestamp),
        provider: res.provider,
        isOutOfScope: res.isOutOfScope,
      };

      setMessages(prev => [...prev, aiMsg]);
    } catch {
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        text: "Could not connect to the assistant right now. You can check your balances, transactions, and goals directly on your dashboard.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        provider: 'Connection Error',
        isOutOfScope: false,
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    }
  };

  const clearChat = async () => {
    await api.clearChatbotHistory().catch(() => undefined);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        text: `Chat cleared. How can I assist you with FinSight or your finances today, ${data.userName || 'friend'}?`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        provider: 'FinSight Python Core',
      },
    ]);
  };

  // Helper to render basic markdown formatting
  const renderFormattedText = (raw: string) => {
    const lines = raw.split('\n');
    return lines.map((line, idx) => {
      // Bold
      let parsed = line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
      // Inline code
      parsed = parsed.replace(/`([^`]+)`/g, '<code class="code-chip">$1</code>');
      // Bullet point
      if (line.trim().startsWith('•') || line.trim().startsWith('*') || line.trim().startsWith('-')) {
        const bulletText = parsed.replace(/^[\s•*-]+/, '');
        return (
          <div key={idx} style={{ display: 'flex', gap: 6, marginBottom: 3, alignItems: 'flex-start' }}>
            <span style={{ color: 'var(--pop)', fontWeight: 'bold' }}>•</span>
            <span dangerouslySetInnerHTML={{ __html: bulletText }} />
          </div>
        );
      }
      if (!line.trim()) {
        return <div key={idx} style={{ height: 6 }} />;
      }
      return (
        <div key={idx} style={{ marginBottom: 4 }} dangerouslySetInnerHTML={{ __html: parsed }} />
      );
    });
  };

  return (
    <>
      {/* Chat Drawer Anchored Above Liquid Glass Control Dock */}
      <div
        style={{
          position: 'fixed',
          bottom: 84,
          right: 28,
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          pointerEvents: isOpen ? 'auto' : 'none',
        }}
      >
        <AnimatePresence>
          {isOpen && (
            <motion.div
              role="region"
              aria-label="FinSight AI Chatbot"
              style={{
                width: 'min(400px, calc(100vw - 32px))',
                height: 'min(580px, calc(100svh - 130px))',
                borderRadius: 20,
                background: 'var(--glass-floating)',
                backdropFilter: 'blur(28px) saturate(160%)',
                WebkitBackdropFilter: 'blur(28px) saturate(160%)',
                border: '1px solid var(--border)',
                boxShadow: 'var(--shadow-studio), var(--studio-specular-rim)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                transformOrigin: 'bottom right',
                zIndex: 10000,
              }}
              initial={{ opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.94 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            >
              {/* Header */}
              <div
                style={{
                  padding: '14px 18px',
                  background: 'linear-gradient(135deg, rgba(249, 115, 22, 0.12), var(--bg2))',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      background: 'linear-gradient(135deg, #ff6b35, #ea580c)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#fff',
                      boxShadow: '0 2px 10px rgba(255, 107, 53, 0.4)',
                    }}
                  >
                    <Bot size={20} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: 'var(--text)' }}>
                        FinSight AI
                      </h3>
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: 6,
                          background: 'rgba(16, 185, 129, 0.15)',
                          color: 'var(--green)',
                          border: '1px solid rgba(16, 185, 129, 0.3)',
                        }}
                      >
                        Python Active
                      </span>
                    </div>
                    <p style={{ fontSize: 12, color: 'var(--text2)', margin: '2px 0 0 0' }}>
                      Account and platform assistant
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button
                    onClick={clearChat}
                    className="btn-ghost"
                    title="Clear Chat History"
                    aria-label="Clear chat history"
                    style={{ padding: 6, borderRadius: 8, color: 'var(--text3)' }}
                  >
                    <Trash2 size={15} />
                  </button>
                  <button
                    onClick={() => setIsOpen(false)}
                    className="btn-ghost"
                    title="Minimize"
                    aria-label="Minimize chatbot window"
                    style={{ padding: 6, borderRadius: 8, color: 'var(--text3)' }}
                  >
                    <ChevronDown size={18} />
                  </button>
                </div>
              </div>

              {/* Guardrail & Storage Scope Notice Badge */}
              <div
                style={{
                  padding: '8px 14px',
                  background: 'var(--surface)',
                  borderBottom: '1px solid var(--border)',
                  fontSize: 12,
                  color: 'var(--text2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <ShieldCheck size={13} color="var(--green)" />
                  <span>FinSight &amp; account scope</span>
                </span>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: storageConnected ? 'rgba(52, 211, 153, 0.14)' : 'var(--bg3)',
                    color: storageConnected ? 'var(--green)' : 'var(--text3)',
                    border: `1px solid ${storageConnected ? 'rgba(52, 211, 153, 0.3)' : 'var(--border)'}`,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {storageLabel}
                </span>
              </div>

              {/* Messages Body */}
              <div
                style={{
                  flex: 1,
                  padding: '16px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                {messages.map(msg => (
                  <div
                    key={msg.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <div
                      style={{
                        maxWidth: '85%',
                        padding: '10px 14px',
                        borderRadius: msg.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                        background:
                          msg.role === 'user'
                            ? 'linear-gradient(135deg, #ff6b35, #ea580c)'
                            : msg.isOutOfScope
                              ? 'rgba(239, 68, 68, 0.08)'
                              : 'var(--bg3, rgba(255,255,255,0.06))',
                        color: msg.role === 'user' ? '#ffffff' : 'var(--text)',
                        border:
                          msg.role === 'user'
                            ? 'none'
                            : msg.isOutOfScope
                              ? '1px solid rgba(239, 68, 68, 0.25)'
                              : '1px solid var(--border)',
                        fontSize: 12.5,
                        lineHeight: 1.5,
                        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                        wordBreak: 'break-word',
                      }}
                    >
                      {msg.isOutOfScope && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            color: '#f87171',
                            fontSize: 11.5,
                            fontWeight: 700,
                            marginBottom: 4,
                            textTransform: 'uppercase',
                            letterSpacing: 0.5,
                          }}
                        >
                          <HelpCircle size={12} /> Out of Domain
                        </div>
                      )}
                      {renderFormattedText(msg.text)}
                    </div>
                    <span
                      style={{
                        fontSize: 11.5,
                        color: 'var(--text3)',
                        marginTop: 3,
                        padding: '0 4px',
                      }}
                    >
                      {msg.timestamp}
                    </span>
                  </div>
                ))}

                {/* Loading indicator */}
                {loading && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px' }}>
                    <div
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: '50%',
                        background: 'rgba(234, 88, 12, 0.1)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Loader2 size={14} className="spin-icon" color="var(--pop)" />
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text3)' }}>
                      Assistant is analyzing...
                    </span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Quick Prompts Chips */}
              <div
                style={{
                  padding: '8px 14px 4px 14px',
                  display: 'flex',
                  gap: 6,
                  overflowX: 'auto',
                  scrollbarWidth: 'none',
                }}
              >
                {SUGGESTED_PROMPTS.map((prompt, i) => (
                  <motion.button
                    key={i}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.025, duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    onClick={() => handleSend(prompt)}
                    disabled={loading}
                    className="btn-ghost"
                    style={{
                      fontSize: 12,
                      padding: '5px 12px',
                      borderRadius: 99,
                      whiteSpace: 'nowrap',
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      color: 'var(--text2)',
                    }}
                  >
                    {prompt}
                  </motion.button>
                ))}
              </div>

              {/* Input Footer */}
              <div
                style={{
                  padding: '10px 14px 14px 14px',
                  borderTop: '1px solid var(--border)',
                  background: 'var(--bg2)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    background: 'var(--bg)',
                    borderRadius: 12,
                    padding: '4px 6px 4px 12px',
                    border: '1px solid var(--border)',
                  }}
                >
                  <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask about FinSight or your balance..."
                    disabled={loading}
                    aria-label="Chat input message"
                    style={{
                      flex: 1,
                      background: 'transparent',
                      border: 'none',
                      borderRadius: 6,
                      padding: '2px 4px',
                      color: 'var(--text)',
                      fontSize: 13,
                    }}
                  />
                  <button
                    onClick={() => handleSend()}
                    disabled={!input.trim() || loading}
                    className="btn-primary"
                    aria-label="Send message to AI assistant"
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      padding: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'linear-gradient(135deg, #ff6b35, #ea580c)',
                      opacity: !input.trim() || loading ? 0.4 : 1,
                    }}
                  >
                    <Send size={14} />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
