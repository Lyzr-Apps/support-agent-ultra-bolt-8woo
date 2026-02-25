'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent, type AIAgentResponse } from '@/lib/aiAgent'
import { useRAGKnowledgeBase, uploadAndTrainDocument } from '@/lib/ragKnowledgeBase'
import { KnowledgeBaseUpload } from '@/components/KnowledgeBaseUpload'
import { cn, generateUUID } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { FiSend, FiPlus, FiMessageSquare, FiMenu, FiX, FiChevronRight, FiUploadCloud, FiBook, FiHelpCircle, FiSettings, FiClock, FiAlertCircle, FiPackage, FiTool, FiUser, FiFileText } from 'react-icons/fi'

// ===================== CONSTANTS =====================

const AGENT_ID = '699f0351f2b62a5079542f4e'
const RAG_ID = '699f033ba098de59fa40033e'

const STORAGE_KEY = 'customer-support-hub-conversations'

const CATEGORY_CONFIG: Record<string, { label: string; className: string; icon: React.ReactNode }> = {
  product_info: { label: 'Product Info', className: 'bg-amber-100 text-amber-800 border-amber-300', icon: <FiPackage className="w-3 h-3" /> },
  technical_support: { label: 'Technical Support', className: 'bg-blue-100 text-blue-800 border-blue-300', icon: <FiTool className="w-3 h-3" /> },
  order_account: { label: 'Orders & Account', className: 'bg-green-100 text-green-800 border-green-300', icon: <FiUser className="w-3 h-3" /> },
  general: { label: 'General', className: 'bg-gray-100 text-gray-700 border-gray-300', icon: <FiHelpCircle className="w-3 h-3" /> },
  complaint: { label: 'Complaint', className: 'bg-red-100 text-red-800 border-red-300', icon: <FiAlertCircle className="w-3 h-3" /> },
  out_of_scope: { label: 'Out of Scope', className: 'bg-purple-100 text-purple-800 border-purple-300', icon: <FiHelpCircle className="w-3 h-3" /> },
}

const QUICK_PROMPTS = [
  { label: 'Product Info', category: 'product_info', prompt: 'I have a question about your products', icon: <FiPackage className="w-4 h-4" /> },
  { label: 'Technical Help', category: 'technical_support', prompt: 'I need technical support with an issue', icon: <FiTool className="w-4 h-4" /> },
  { label: 'Orders & Account', category: 'order_account', prompt: 'I have a question about my order or account', icon: <FiUser className="w-4 h-4" /> },
  { label: 'General Questions', category: 'general', prompt: 'I have a general question', icon: <FiHelpCircle className="w-4 h-4" /> },
  { label: 'Complaints', category: 'complaint', prompt: 'I would like to file a complaint', icon: <FiAlertCircle className="w-4 h-4" /> },
]

const SAMPLE_CONVERSATIONS: Conversation[] = [
  {
    id: 'sample-1',
    title: 'Product warranty inquiry',
    sessionId: 'sample-session-1',
    category: 'product_info',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 86400000).toISOString(),
    messages: [
      { id: 's1-1', role: 'user', content: 'What is your warranty policy for electronics?', timestamp: new Date(Date.now() - 86400000).toISOString() },
      { id: 's1-2', role: 'assistant', content: 'Our electronics come with a comprehensive **2-year warranty** that covers:\n\n- Manufacturing defects\n- Hardware malfunctions\n- Battery issues (first 12 months)\n\nTo make a warranty claim, please have your order number and proof of purchase ready. You can initiate a claim through our support portal or by contacting us directly.', category: 'product_info', resources: [{ title: 'Warranty Policy Guide', description: 'Complete overview of our warranty terms and conditions', type: 'guide' }, { title: 'Claim Submission Form', description: 'Online form to submit a warranty claim', type: 'form' }], followUpSuggestion: 'Would you like to start a warranty claim for a specific product?', timestamp: new Date(Date.now() - 86300000).toISOString() },
    ],
  },
  {
    id: 'sample-2',
    title: 'Technical setup help',
    sessionId: 'sample-session-2',
    category: 'technical_support',
    createdAt: new Date(Date.now() - 172800000).toISOString(),
    updatedAt: new Date(Date.now() - 172800000).toISOString(),
    messages: [
      { id: 's2-1', role: 'user', content: 'How do I set up my new smart home device?', timestamp: new Date(Date.now() - 172800000).toISOString() },
      { id: 's2-2', role: 'assistant', content: 'Here is a step-by-step guide to set up your smart home device:\n\n### Step 1: Unbox and Power On\nRemove the device from packaging and connect it to a power source using the included adapter.\n\n### Step 2: Download the App\nInstall our companion app from the App Store or Google Play.\n\n### Step 3: Connect to Wi-Fi\nOpen the app, create an account, and follow the on-screen instructions to connect your device to your home Wi-Fi network.\n\n### Step 4: Configure Settings\nCustomize your preferences including notifications, automation rules, and voice assistant integration.', category: 'technical_support', resources: [{ title: 'Setup Video Tutorial', description: 'Watch a 5-minute walkthrough of the setup process', type: 'video' }, { title: 'Troubleshooting Guide', description: 'Common setup issues and solutions', type: 'guide' }], followUpSuggestion: 'Are you experiencing any specific issues during setup?', timestamp: new Date(Date.now() - 172700000).toISOString() },
    ],
  },
]

// ===================== TYPES =====================

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  category?: string
  resources?: Array<{ title: string; description: string; type: string }>
  followUpSuggestion?: string
  timestamp: string
}

interface Conversation {
  id: string
  title: string
  messages: Message[]
  sessionId: string
  category?: string
  createdAt: string
  updatedAt: string
}

// ===================== HELPERS =====================

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function formatTimestamp(ts: string): string {
  try {
    const date = new Date(ts)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffDays = Math.floor(diffMs / 86400000)
    if (diffDays === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
    if (diffDays === 1) return 'Yesterday'
    if (diffDays < 7) return `${diffDays} days ago`
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}

function getResourceIcon(type: string) {
  switch (type) {
    case 'guide':
      return <FiBook className="w-4 h-4 text-amber-700" />
    case 'form':
      return <FiFileText className="w-4 h-4 text-green-700" />
    case 'video':
      return <FiHelpCircle className="w-4 h-4 text-blue-700" />
    default:
      return <FiFileText className="w-4 h-4 text-muted-foreground" />
  }
}

// ===================== ERROR BOUNDARY =====================

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ===================== SUB-COMPONENTS =====================

function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 max-w-[85%]">
      <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0 mt-1">
        <FiMessageSquare className="w-4 h-4 text-primary-foreground" />
      </div>
      <div className="bg-card border border-border/50 rounded-2xl rounded-tl-sm px-4 py-3 shadow-md">
        <div className="flex gap-1.5 items-center h-5">
          <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" />
          <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }} />
          <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }} />
        </div>
      </div>
    </div>
  )
}

function ResourceCard({ resource }: { resource: { title: string; description: string; type: string } }) {
  return (
    <div className="flex items-start gap-3 p-3 bg-secondary/60 rounded-lg border border-border/30 hover:shadow-md transition-all duration-200 cursor-pointer">
      <div className="mt-0.5 flex-shrink-0">
        {getResourceIcon(resource.type)}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">{resource.title}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{resource.description}</p>
      </div>
      <FiChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" />
    </div>
  )
}

function CategoryBadge({ category }: { category: string }) {
  const config = CATEGORY_CONFIG[category] ?? CATEGORY_CONFIG.general
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border', config.className)}>
      {config.icon}
      {config.label}
    </span>
  )
}

function ChatMessage({
  message,
  onFollowUpClick,
}: {
  message: Message
  onFollowUpClick: (text: string) => void
}) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[75%]">
          <div className="bg-primary text-primary-foreground rounded-2xl rounded-tr-sm px-4 py-3 shadow-md">
            <p className="text-sm leading-relaxed">{message.content}</p>
          </div>
          <p className="text-[10px] text-muted-foreground mt-1 text-right">
            {formatTimestamp(message.timestamp)}
          </p>
        </div>
      </div>
    )
  }

  const resources = Array.isArray(message.resources) ? message.resources : []

  return (
    <div className="flex items-start gap-3 max-w-[85%]">
      <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0 mt-1">
        <FiMessageSquare className="w-4 h-4 text-primary-foreground" />
      </div>
      <div className="flex-1 min-w-0 space-y-2">
        <div className="bg-card border border-border/50 rounded-2xl rounded-tl-sm px-4 py-3 shadow-md">
          {message.category && (
            <div className="mb-2">
              <CategoryBadge category={message.category} />
            </div>
          )}
          <div className="text-foreground leading-relaxed">
            {renderMarkdown(message.content)}
          </div>
        </div>

        {resources.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground ml-1">Self-Service Resources</p>
            {resources.map((res, idx) => (
              <ResourceCard key={idx} resource={res} />
            ))}
          </div>
        )}

        {message.followUpSuggestion && (
          <button
            onClick={() => onFollowUpClick(message.followUpSuggestion ?? '')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent/15 text-accent-foreground border border-accent/30 text-xs font-medium hover:bg-accent/25 transition-colors"
            style={{ color: 'hsl(43 75% 38%)' }}
          >
            <FiChevronRight className="w-3 h-3" />
            {message.followUpSuggestion}
          </button>
        )}

        <p className="text-[10px] text-muted-foreground ml-1">
          {formatTimestamp(message.timestamp)}
        </p>
      </div>
    </div>
  )
}

function WelcomeScreen({
  onPromptClick,
}: {
  onPromptClick: (prompt: string) => void
}) {
  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="text-center max-w-lg">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-6">
          <FiMessageSquare className="w-8 h-8 text-primary" />
        </div>
        <h2 className="text-2xl font-bold text-foreground font-serif mb-2">
          Welcome to Customer Support
        </h2>
        <p className="text-muted-foreground text-sm mb-8 max-w-md mx-auto">
          Get instant answers to your questions. Choose a topic below or type your question directly.
        </p>
        <div className="flex flex-wrap gap-2 justify-center">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp.category}
              onClick={() => onPromptClick(qp.prompt)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-card border border-border/50 text-sm font-medium text-foreground hover:bg-secondary hover:shadow-md transition-all duration-200"
            >
              {qp.icon}
              {qp.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function SidebarConversationItem({
  conversation,
  isActive,
  onClick,
}: {
  conversation: Conversation
  isActive: boolean
  onClick: () => void
}) {
  const lastMessage = conversation.messages[conversation.messages.length - 1]
  const snippet = lastMessage?.content?.slice(0, 50) ?? ''
  const cat = conversation.category ?? 'general'
  const config = CATEGORY_CONFIG[cat] ?? CATEGORY_CONFIG.general

  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full text-left px-3 py-3 rounded-lg transition-all duration-200 group',
        isActive
          ? 'bg-primary/10 border border-primary/20'
          : 'hover:bg-secondary/60 border border-transparent'
      )}
    >
      <div className="flex items-start gap-2">
        <FiMessageSquare className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground truncate">{conversation.title}</p>
          <p className="text-xs text-muted-foreground truncate mt-0.5">{snippet}{snippet.length >= 50 ? '...' : ''}</p>
          <div className="flex items-center gap-2 mt-1.5">
            <span className={cn('inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border', config.className)}>
              {config.label}
            </span>
            <span className="text-[10px] text-muted-foreground">
              {formatTimestamp(conversation.updatedAt)}
            </span>
          </div>
        </div>
      </div>
    </button>
  )
}

function AgentStatusSection({ isActive }: { isActive: boolean }) {
  return (
    <div className="p-3 border-t border-border/30">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-2">Agent Status</p>
      <div className="flex items-center gap-2">
        <span className={cn('w-2 h-2 rounded-full', isActive ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/40')} />
        <div className="min-w-0">
          <p className="text-xs font-medium text-foreground truncate">Customer Support Agent</p>
          <p className="text-[10px] text-muted-foreground">{isActive ? 'Processing...' : 'Ready'}</p>
        </div>
      </div>
    </div>
  )
}

// ===================== MAIN PAGE =====================

export default function Page() {
  // State
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [kbOpen, setKbOpen] = useState(false)
  const [sampleDataOn, setSampleDataOn] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Load from localStorage on mount
  useEffect(() => {
    setMounted(true)
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed) && parsed.length > 0) {
          setConversations(parsed)
          setActiveConversationId(parsed[0]?.id ?? null)
        }
      }
    } catch {
      // ignore
    }
  }, [])

  // Save to localStorage when conversations change
  useEffect(() => {
    if (mounted && !sampleDataOn) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations))
      } catch {
        // ignore
      }
    }
  }, [conversations, mounted, sampleDataOn])

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [conversations, activeConversationId, isLoading])

  // Responsive sidebar
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 768) {
        setSidebarOpen(false)
      }
    }
    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Get display conversations (sample or real)
  const displayConversations = sampleDataOn ? SAMPLE_CONVERSATIONS : conversations
  const activeConversation = displayConversations.find((c) => c.id === activeConversationId) ?? null
  const activeMessages = activeConversation?.messages ?? []

  // Handlers
  const createNewConversation = useCallback(() => {
    const newConv: Conversation = {
      id: generateUUID(),
      title: 'New Conversation',
      messages: [],
      sessionId: generateUUID(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    setConversations((prev) => [newConv, ...prev])
    setActiveConversationId(newConv.id)
    setErrorMsg(null)
    inputRef.current?.focus()
  }, [])

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || isLoading) return

      setErrorMsg(null)
      setInputValue('')

      let convId = activeConversationId
      let sessionId = activeConversation?.sessionId ?? generateUUID()

      // If no active conversation or using sample data, create one
      if (!convId || sampleDataOn) {
        const newConv: Conversation = {
          id: generateUUID(),
          title: trimmed.slice(0, 50),
          messages: [],
          sessionId: generateUUID(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
        sessionId = newConv.sessionId
        convId = newConv.id

        if (sampleDataOn) {
          setSampleDataOn(false)
        }
        setConversations((prev) => [newConv, ...prev])
        setActiveConversationId(convId)
      }

      const userMsg: Message = {
        id: generateUUID(),
        role: 'user',
        content: trimmed,
        timestamp: new Date().toISOString(),
      }

      // Add user message
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                messages: [...c.messages, userMsg],
                title: c.messages.length === 0 ? trimmed.slice(0, 50) : c.title,
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      )

      // Call agent
      setIsLoading(true)
      setActiveAgentId(AGENT_ID)

      try {
        const result = await callAIAgent(trimmed, AGENT_ID, { session_id: sessionId })

        if (result.success) {
          const agentResult = result?.response?.result
          let parsed: Record<string, unknown> = {}

          if (typeof agentResult === 'string') {
            try {
              parsed = JSON.parse(agentResult)
            } catch {
              parsed = { response: agentResult, category: 'general', resources: [], follow_up_suggestion: '' }
            }
          } else if (agentResult && typeof agentResult === 'object') {
            parsed = agentResult as Record<string, unknown>
          } else {
            parsed = { response: result?.response?.message ?? 'No response received.', category: 'general', resources: [], follow_up_suggestion: '' }
          }

          const responseText = (typeof parsed?.response === 'string' ? parsed.response : '') || (typeof parsed?.text === 'string' ? parsed.text : '') || (typeof parsed?.message === 'string' ? parsed.message : '') || 'I received your message but could not generate a detailed response.'
          const category = (typeof parsed?.category === 'string' ? parsed.category : 'general')
          const resources = Array.isArray(parsed?.resources) ? parsed.resources as Array<{ title: string; description: string; type: string }> : []
          const followUp = (typeof parsed?.follow_up_suggestion === 'string' ? parsed.follow_up_suggestion : '')

          const assistantMsg: Message = {
            id: generateUUID(),
            role: 'assistant',
            content: responseText,
            category,
            resources,
            followUpSuggestion: followUp,
            timestamp: new Date().toISOString(),
          }

          setConversations((prev) =>
            prev.map((c) =>
              c.id === convId
                ? {
                    ...c,
                    messages: [...c.messages, assistantMsg],
                    category: category !== 'general' ? category : c.category,
                    updatedAt: new Date().toISOString(),
                  }
                : c
            )
          )
        } else {
          setErrorMsg(result?.error ?? 'Failed to get a response. Please try again.')
        }
      } catch (err) {
        setErrorMsg('An unexpected error occurred. Please try again.')
      } finally {
        setIsLoading(false)
        setActiveAgentId(null)
      }
    },
    [activeConversationId, activeConversation, isLoading, sampleDataOn]
  )

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(inputValue)
    }
  }

  const handleFollowUpClick = (text: string) => {
    if (text) {
      setInputValue(text)
      inputRef.current?.focus()
    }
  }

  const handleQuickPrompt = (prompt: string) => {
    sendMessage(prompt)
  }

  return (
    <ErrorBoundary>
      <div className="h-screen flex flex-col bg-background text-foreground overflow-hidden">
        {/* ========== TOP HEADER ========== */}
        <header className="flex-shrink-0 h-14 border-b border-border/30 bg-card/80 backdrop-blur-sm flex items-center px-4 gap-3 z-20">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary transition-colors"
          >
            {sidebarOpen ? <FiX className="w-5 h-5 text-foreground" /> : <FiMenu className="w-5 h-5 text-foreground" />}
          </button>

          <Separator orientation="vertical" className="h-6 bg-border/40" />

          <div className="flex items-center gap-2 flex-1">
            <FiMessageSquare className="w-5 h-5 text-primary" />
            <h1 className="text-lg font-bold text-foreground font-serif tracking-wide">Customer Support Hub</h1>
          </div>

          {/* Sample Data Toggle */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground hidden sm:inline">Sample Data</span>
            <button
              role="switch"
              aria-checked={sampleDataOn}
              onClick={() => {
                setSampleDataOn(!sampleDataOn)
                if (!sampleDataOn) {
                  setActiveConversationId(SAMPLE_CONVERSATIONS[0]?.id ?? null)
                } else {
                  setActiveConversationId(conversations[0]?.id ?? null)
                }
              }}
              className={cn(
                'relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-200',
                sampleDataOn ? 'bg-primary' : 'bg-muted'
              )}
            >
              <span className={cn('inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform duration-200', sampleDataOn ? 'translate-x-[18px]' : 'translate-x-[3px]')} />
            </button>
          </div>
        </header>

        <div className="flex flex-1 overflow-hidden">
          {/* ========== SIDEBAR ========== */}
          <aside
            className={cn(
              'flex-shrink-0 border-r border-border/30 bg-card/50 flex flex-col transition-all duration-300 overflow-hidden z-10',
              sidebarOpen ? 'w-72' : 'w-0'
            )}
          >
            {sidebarOpen && (
              <>
                {/* New Chat Button */}
                <div className="p-3">
                  <Button
                    onClick={createNewConversation}
                    className="w-full justify-start gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
                    size="sm"
                  >
                    <FiPlus className="w-4 h-4" />
                    New Conversation
                  </Button>
                </div>

                <Separator className="bg-border/30" />

                {/* Chat History */}
                <div className="flex-1 overflow-hidden flex flex-col">
                  <p className="px-3 pt-3 pb-1 text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Conversations</p>
                  <ScrollArea className="flex-1 px-2">
                    <div className="space-y-1 py-1">
                      {displayConversations.length === 0 ? (
                        <div className="text-center py-8">
                          <FiMessageSquare className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                          <p className="text-xs text-muted-foreground">No conversations yet</p>
                          <p className="text-[10px] text-muted-foreground mt-1">Start a new chat to begin</p>
                        </div>
                      ) : (
                        displayConversations.map((conv) => (
                          <SidebarConversationItem
                            key={conv.id}
                            conversation={conv}
                            isActive={conv.id === activeConversationId}
                            onClick={() => {
                              setActiveConversationId(conv.id)
                              if (window.innerWidth < 768) setSidebarOpen(false)
                            }}
                          />
                        ))
                      )}
                    </div>
                  </ScrollArea>
                </div>

                <Separator className="bg-border/30" />

                {/* Knowledge Base Section */}
                <div className="flex-shrink-0">
                  <button
                    onClick={() => setKbOpen(!kbOpen)}
                    className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium text-muted-foreground hover:bg-secondary/50 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <FiUploadCloud className="w-3.5 h-3.5" />
                      Knowledge Base
                    </span>
                    <FiChevronRight className={cn('w-3.5 h-3.5 transition-transform', kbOpen && 'rotate-90')} />
                  </button>
                  {kbOpen && (
                    <div className="px-3 pb-3">
                      <KnowledgeBaseUpload ragId={RAG_ID} className="[&_input]:text-xs" />
                    </div>
                  )}
                </div>

                {/* Agent Status */}
                <AgentStatusSection isActive={activeAgentId !== null} />
              </>
            )}
          </aside>

          {/* ========== MAIN CHAT AREA ========== */}
          <main className="flex-1 flex flex-col overflow-hidden">
            {/* Chat Header */}
            <div className="flex-shrink-0 h-12 border-b border-border/20 bg-card/30 flex items-center px-4 gap-2">
              <FiMessageSquare className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm font-medium text-foreground truncate">
                {activeConversation?.title ?? 'New Conversation'}
              </span>
              {activeConversation?.category && (
                <CategoryBadge category={activeConversation.category} />
              )}
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-hidden">
              {activeMessages.length === 0 && !isLoading ? (
                <WelcomeScreen onPromptClick={handleQuickPrompt} />
              ) : (
                <ScrollArea className="h-full">
                  <div className="max-w-3xl mx-auto p-6 space-y-6">
                    {activeMessages.map((msg) => (
                      <ChatMessage
                        key={msg.id}
                        message={msg}
                        onFollowUpClick={handleFollowUpClick}
                      />
                    ))}
                    {isLoading && <TypingIndicator />}
                    <div ref={messagesEndRef} />
                  </div>
                </ScrollArea>
              )}
            </div>

            {/* Error Message */}
            {errorMsg && (
              <div className="flex-shrink-0 mx-4 mb-2">
                <div className="max-w-3xl mx-auto bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-2 flex items-center gap-2">
                  <FiAlertCircle className="w-4 h-4 text-destructive flex-shrink-0" />
                  <p className="text-xs text-destructive flex-1">{errorMsg}</p>
                  <button onClick={() => setErrorMsg(null)} className="text-destructive hover:text-destructive/80">
                    <FiX className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Input Bar */}
            <div className="flex-shrink-0 border-t border-border/20 bg-card/30 p-4">
              <div className="max-w-3xl mx-auto flex items-center gap-3">
                <div className="flex-1 relative">
                  <Input
                    ref={inputRef}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask a question..."
                    disabled={isLoading}
                    className="pr-4 py-5 rounded-xl bg-background border-border/50 text-sm placeholder:text-muted-foreground/60 focus-visible:ring-primary/30"
                  />
                </div>
                <Button
                  onClick={() => sendMessage(inputValue)}
                  disabled={isLoading || !inputValue.trim()}
                  size="icon"
                  className="h-10 w-10 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
                >
                  <FiSend className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-center text-[10px] text-muted-foreground/50 mt-2">
                Powered by AI. Responses may not always be accurate.
              </p>
            </div>
          </main>
        </div>
      </div>
    </ErrorBoundary>
  )
}
