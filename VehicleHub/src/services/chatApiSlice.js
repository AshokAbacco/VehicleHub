// VehicleHub/VehicleHub/src/services/chatApiSlice.js
// Buyer <-> seller chat. Messages from the website and the Motor Konnect app share the same inbox.
import { apiSlice } from './apiSlice.js';

export const chatApi = apiSlice.injectEndpoints({
    endpoints: (builder) => ({
        getMyConversations: builder.query({
            query: () => '/conversations',
            providesTags: ['Conversation'],
        }),
        startConversation: builder.mutation({
            query: (vehicleId) => ({ url: '/conversations', method: 'POST', body: { vehicleId } }),
            invalidatesTags: ['Conversation'],
        }),
        getMessages: builder.query({
            query: (conversationId) => `/conversations/${conversationId}/messages`,
            providesTags: (_r, _e, id) => [{ type: 'Message', id }],
        }),
        // body: { text } or { offerPrice }
        sendMessage: builder.mutation({
            query: ({ conversationId, ...body }) => ({ url: `/conversations/${conversationId}/messages`, method: 'POST', body }),
            invalidatesTags: (_r, _e, { conversationId }) => ['Conversation', { type: 'Message', id: conversationId }],
        }),
        markConversationRead: builder.mutation({
            query: (conversationId) => ({ url: `/conversations/${conversationId}/read`, method: 'PATCH' }),
            invalidatesTags: ['Conversation'],
        }),
        setBlocked: builder.mutation({
            query: ({ conversationId, blocked }) => ({ url: `/conversations/${conversationId}/block`, method: blocked ? 'POST' : 'DELETE' }),
            invalidatesTags: (_r, _e, { conversationId }) => ['Conversation', { type: 'Message', id: conversationId }],
        }),
        // Pass conversationId to report the other person, or vehicleId to report a listing
        sendReport: builder.mutation({
            query: ({ conversationId, vehicleId, reason, details }) => ({
                url: conversationId ? `/conversations/${conversationId}/report` : `/vehicles/${vehicleId}/report`,
                method: 'POST',
                body: { reason, details },
            }),
        }),
    }),
    overrideExisting: false,
});

export const {
    useGetMyConversationsQuery,
    useStartConversationMutation,
    useGetMessagesQuery,
    useSendMessageMutation,
    useMarkConversationReadMutation,
    useSetBlockedMutation,
    useSendReportMutation,
} = chatApi;
