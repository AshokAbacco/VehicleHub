// VehicleHub/VehicleHub/src/components/chat/ChatPage.jsx
// Messages page for buyers (/buyer/dashboard/messages) and sellers / dealers (.../dashboard/messages).
// ?chat=<conversationId> opens a conversation. New messages are fetched every few seconds.
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { toast } from 'react-hot-toast';
import { ArrowLeft, Ban, Flag, IndianRupee, Loader2, MessageSquare, Send } from 'lucide-react';
import {
    useGetMyConversationsQuery, useGetMessagesQuery, useSendMessageMutation,
    useMarkConversationReadMutation, useSetBlockedMutation,
} from '../../services/chatApiSlice.js';
import { ReportModal } from './ReportModal.jsx';

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const clock = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const day = (t) => {
    const d = new Date(t);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return 'Today';
    today.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return 'Yesterday';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};
const errorText = (err, fallback) => err?.data?.message || fallback;

const Avatar = ({ name }) => (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#001f3f] to-[#2d6cdf] text-sm font-bold text-white">
        {(name || 'U')[0].toUpperCase()}
    </span>
);

const ConversationRow = ({ c, active, onOpen }) => (
    <button onClick={onOpen} aria-current={active || undefined} className={`flex w-full items-center gap-3 border-b border-slate-100 p-3.5 text-left transition hover:bg-slate-50 ${active ? 'bg-[#e6f2ff] hover:bg-[#e6f2ff]' : ''}`}>
        <Avatar name={c.otherName} />
        <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-slate-900">{c.otherName}</span>
                <span className="shrink-0 text-[11px] text-slate-500">{day(c.lastMessage?.time || c.updatedAt) === 'Today' ? clock(c.lastMessage?.time || c.updatedAt) : day(c.lastMessage?.time || c.updatedAt)}</span>
            </span>
            {c.vehicle && <span className="block truncate text-xs font-medium text-[#001f3f]">{c.vehicle.title}</span>}
            <span className="flex items-center justify-between gap-2">
                <span className={`truncate text-xs ${c.unread ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>
                    {c.lastMessage ? `${c.lastMessage.mine ? 'You: ' : ''}${c.lastMessage.text}` : 'No messages yet'}
                </span>
                {c.unread > 0 && <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{c.unread > 99 ? '99+' : c.unread}</span>}
            </span>
        </span>
    </button>
);

const Thread = ({ id, onBack }) => {
    const { data, isLoading, isError, error } = useGetMessagesQuery(id, { pollingInterval: 4000, skipPollingIfUnfocused: true, refetchOnMountOrArgChange: true });
    const [sendMessage, { isLoading: sending }] = useSendMessageMutation();
    const [markRead] = useMarkConversationReadMutation();
    const [setBlocked, { isLoading: blocking }] = useSetBlockedMutation();
    const [draft, setDraft] = useState('');
    const [offerMode, setOfferMode] = useState(false);
    const [reporting, setReporting] = useState(false);
    const scrollRef = useRef(null);

    const conversation = data?.data?.conversation;
    const messages = data?.data?.messages || [];
    const last = messages[messages.length - 1];

    // New message (or chat opened): scroll down, and mark it read if the other person wrote it
    useEffect(() => {
        if (!last?.id) return;
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
        if (!last.mine) markRead(id);
    }, [last?.id, last?.mine, id, markRead]);

    const submit = async (e) => {
        e.preventDefault();
        const value = draft.trim();
        if (!value || sending) return;
        const offerPrice = Number(value.replace(/[^\d.]/g, ''));
        if (offerMode && !(offerPrice > 0)) return toast.error('Enter a valid price');
        try {
            await sendMessage({ conversationId: id, ...(offerMode ? { offerPrice } : { text: value }) }).unwrap();
            setDraft('');
            setOfferMode(false);
        } catch (err) {
            toast.error(errorText(err, 'Message not sent. Please try again.')); // the draft stays in the box
        }
    };

    const toggleBlock = async () => {
        try {
            const res = await setBlocked({ conversationId: id, blocked: !conversation.blockedByMe }).unwrap();
            toast.success(res.message);
        } catch (err) {
            toast.error(errorText(err, 'Please try again.'));
        }
    };

    if (isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[#001f3f]" /></div>;
    if (!conversation) {
        return (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-slate-600">
                {isError ? errorText(error, "Couldn't load this chat.") : 'Chat not found.'}
                <button onClick={onBack} className="font-semibold text-[#001f3f] underline">Back to messages</button>
            </div>
        );
    }

    const v = conversation.vehicle;
    return (
        <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-3 border-b border-slate-200 px-3 py-3 sm:px-4">
                <button onClick={onBack} aria-label="Back to messages" className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 md:hidden"><ArrowLeft size={18} /></button>
                <Avatar name={conversation.otherName} />
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900">{conversation.otherName}</p>
                    <p className="text-xs text-slate-500">{conversation.otherRole}</p>
                </div>
                <button onClick={() => setReporting(true)} title="Report" aria-label="Report this person" className="rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-red-600"><Flag size={16} /></button>
                <button onClick={toggleBlock} disabled={blocking} title={conversation.blockedByMe ? 'Unblock' : 'Block'} aria-label={conversation.blockedByMe ? 'Unblock this person' : 'Block this person'} className={`rounded-full p-2 hover:bg-slate-100 ${conversation.blockedByMe ? 'text-red-600' : 'text-slate-500 hover:text-red-600'}`}><Ban size={16} /></button>
            </div>

            {v && (
                <Link to={`/vehicle/${v.id}`} className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-4 py-2.5 transition hover:bg-slate-100">
                    {v.image && <img src={v.image} alt="" className="h-10 w-14 shrink-0 rounded-lg object-cover" />}
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{v.title}</span>
                    {!v.live && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">{v.status === 'SOLD' ? 'Sold' : 'Not on sale'}</span>}
                    <span className="shrink-0 text-sm font-bold text-[#001f3f]">{rupees(v.price)}</span>
                </Link>
            )}
            <p className="bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-800">Never pay in advance. Meet, inspect the vehicle, then pay.</p>

            <div ref={scrollRef} className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50/60 px-3 py-4 sm:px-4">
                {messages.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Ask about the vehicle or send a price offer.</p>}
                {messages.map((m, i) => (
                    <div key={m.id}>
                        {(i === 0 || day(m.time) !== day(messages[i - 1].time)) && <p className="my-3 text-center text-[11px] font-semibold text-slate-500">{day(m.time)}</p>}
                        <div className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-sm ${m.mine ? 'rounded-br-sm bg-[#001f3f] text-white' : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'}`}>
                                {m.offerPrice ? (
                                    <>
                                        <p className={`text-xs font-semibold ${m.mine ? 'text-emerald-200' : 'text-emerald-700'}`}>Price offer</p>
                                        <p className="text-lg font-extrabold">{rupees(m.offerPrice)}</p>
                                    </>
                                ) : <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                                <p className={`mt-0.5 text-right text-[10px] ${m.mine ? 'text-white/70' : 'text-slate-500'}`}>{clock(m.time)}</p>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {conversation.blocked ? (
                <p className="border-t border-slate-200 px-4 py-4 text-center text-sm text-slate-600">
                    {conversation.blockedByMe ? 'You blocked this person. Unblock to send messages.' : "You can't message this person."}
                </p>
            ) : (
                <form onSubmit={submit} className="flex items-center gap-2 border-t border-slate-200 px-3 py-3">
                    <button type="button" onClick={() => { setOfferMode((o) => !o); setDraft(''); }} aria-pressed={offerMode} title="Send a price offer" className={`flex h-10 shrink-0 items-center gap-1 rounded-full border-2 px-3 text-xs font-bold transition ${offerMode ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-200 text-slate-700 hover:border-emerald-600'}`}>
                        <IndianRupee size={14} /> Offer
                    </button>
                    <input
                        value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={offerMode ? 12 : 2000}
                        inputMode={offerMode ? 'numeric' : 'text'} placeholder={offerMode ? 'Your price, e.g. 450000' : 'Type a message'} aria-label={offerMode ? 'Offer price' : 'Message'}
                        className="min-w-0 flex-1 rounded-full border-2 border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-900 focus:border-[#001f3f] focus:bg-white focus:outline-none"
                    />
                    <button type="submit" disabled={!draft.trim() || sending} aria-label="Send" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#001f3f] text-white transition hover:bg-[#002a55] disabled:opacity-40">
                        {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                    </button>
                </form>
            )}
            {reporting && <ReportModal conversationId={id} name={conversation.otherName} onClose={() => setReporting(false)} />}
        </div>
    );
};

export const ChatPage = () => {
    const [params, setParams] = useSearchParams();
    const openId = params.get('chat');
    const { data, isLoading, isError, refetch } = useGetMyConversationsQuery(undefined, { pollingInterval: 15000, skipPollingIfUnfocused: true });
    const conversations = data?.data?.conversations || [];
    const open = (id) => setParams(id ? { chat: id } : {});

    return (
        <div className="space-y-4">
            <Helmet><title>Messages | VehicleHub</title></Helmet>
            <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900"><MessageSquare size={22} className="text-[#001f3f]" /> Messages</h1>
            <div className="flex h-[calc(100dvh-12rem)] min-h-[26rem] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className={`w-full shrink-0 overflow-y-auto border-r border-slate-200 md:block md:w-80 ${openId ? 'hidden' : ''}`}>
                    {isLoading ? (
                        <div className="flex h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[#001f3f]" /></div>
                    ) : isError ? (
                        <p className="p-6 text-center text-sm text-slate-600">Couldn't load your messages. <button onClick={refetch} className="font-semibold text-[#001f3f] underline">Try again</button></p>
                    ) : conversations.length === 0 ? (
                        <p className="p-6 text-center text-sm text-slate-600">No messages yet. Chats about vehicles appear here.</p>
                    ) : conversations.map((c) => <ConversationRow key={c.id} c={c} active={c.id === openId} onOpen={() => open(c.id)} />)}
                </div>
                {openId
                    ? <Thread key={openId} id={openId} onBack={() => open(null)} />
                    : <div className="hidden flex-1 items-center justify-center text-sm text-slate-500 md:flex">Select a chat</div>}
            </div>
        </div>
    );
};
