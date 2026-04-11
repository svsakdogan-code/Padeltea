import React from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
// @ts-ignore
import { Ionicons } from '@expo/vector-icons';
import { deleteDoc, doc } from 'firebase/firestore';
import { db } from '../services/firebase';

export type LobbySocialTabContentProps = {
  styles: Record<string, any>;
  colors: { text: string; textMuted: string; primary: string; danger: string; success: string; inputBg: string; border: string; bg: string };
  theme: string;
  t: Record<string, string>;
  dashboardTabBarHeight: number;
  socialTab: string;
  setSocialTab: (tab: string) => void;
  pendingRequests: any[];
  myFriends: any[];
  setProfileDetailUser: (u: any) => void;
  rejectRequest: (req: any) => void;
  acceptRequest: (req: any) => void;
  setActiveTab: (tab: string) => void;
  navigation: { navigate: (name: string, params?: any) => void };
  searchText: string;
  setSearchText: (s: string) => void;
  handleSearchUser: () => void;
  searching: boolean;
  searchResults: any[];
  sentRequestsInSession: string[];
  sendFriendRequest: (usr: any) => void;
  incomingHistory: any[];
  outgoingHistory: any[];
  getFlag: (code: string) => string;
  onSearchFocus?: () => void;
};

export default function LobbySocialTabContent({
  styles,
  colors,
  theme,
  t,
  dashboardTabBarHeight,
  socialTab,
  setSocialTab,
  pendingRequests,
  myFriends,
  setProfileDetailUser,
  rejectRequest,
  acceptRequest,
  setActiveTab,
  navigation,
  searchText,
  setSearchText,
  handleSearchUser,
  searching,
  searchResults,
  sentRequestsInSession,
  sendFriendRequest,
  incomingHistory,
  outgoingHistory,
  getFlag,
  onSearchFocus,
}: LobbySocialTabContentProps) {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View
        style={{
          flex: 1,
          minHeight: 0,
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: dashboardTabBarHeight,
          backgroundColor: colors.bg,
        }}
      >
        <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800', marginBottom: 10 }}>{t.padelNetwork}</Text>

        <View style={[styles.tabRow, { borderBottomColor: colors.border }]}>
          <Pressable
            style={[styles.tabButton, socialTab === 'friends' && { borderBottomColor: colors.primary }]}
            onPress={() => setSocialTab('friends')}
          >
            <Text
              style={[
                styles.tabText,
                { color: colors.textMuted },
                socialTab === 'friends' && { color: colors.primary, fontWeight: 'bold' },
              ]}
            >
              {t.myFriends}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tabButton, socialTab === 'requests' && { borderBottomColor: colors.primary }]}
            onPress={() => setSocialTab('requests')}
          >
            <Text
              style={[
                styles.tabText,
                { color: colors.textMuted },
                socialTab === 'requests' && { color: colors.primary, fontWeight: 'bold' },
              ]}
            >
              {t.requests} {pendingRequests.length > 0 && `(${pendingRequests.length})`}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tabButton, socialTab === 'add' && { borderBottomColor: colors.primary }]}
            onPress={() => setSocialTab('add')}
          >
            <Text
              style={[
                styles.tabText,
                { color: colors.textMuted },
                socialTab === 'add' && { color: colors.primary, fontWeight: 'bold' },
              ]}
            >
              {t.searchPlayer}
            </Text>
          </Pressable>
        </View>

        <ScrollView style={{ flex: 1, width: '100%' }} contentContainerStyle={{ paddingBottom: 20 }} keyboardShouldPersistTaps="handled">
          {socialTab === 'friends' && (
            <View style={{ marginTop: 10 }}>
              {myFriends.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t.noFriends}</Text>
              ) : (
                myFriends.map((f, i) => (
                  <Pressable
                    key={f.uid ?? i}
                    onPress={() => setProfileDetailUser(f)}
                    style={[styles.userListItem, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Image
                        source={{
                          uri: f.aiAvatarUrl || f.avatarUrl || 'https://cdn-icons-png.flaticon.com/512/4128/4128176.png',
                        }}
                        style={[{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.primary }] as any}
                      />
                      <View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={{ color: colors.text, fontSize: 16, fontWeight: 'bold' }}>{f.username}</Text>
                          <Text style={{ fontSize: 14 }}>{getFlag(f.country)}</Text>
                        </View>
                        {f.fullName ? <Text style={{ color: colors.textMuted, fontSize: 11 }}>{f.fullName}</Text> : null}
                      </View>
                    </View>
                  </Pressable>
                ))
              )}
            </View>
          )}

          {socialTab === 'requests' && (
            <View style={{ marginTop: 10 }}>
              {pendingRequests.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t.noRequests}</Text>
              ) : (
                pendingRequests.map((req) => (
                  <View key={req.id} style={[styles.userListItem, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                      <Ionicons
                        name={req.type === 'match_invite' ? 'play-circle' : 'person-add'}
                        size={28}
                        color={req.type === 'match_invite' ? colors.primary : colors.success}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontSize: 15, fontWeight: 'bold' }}>{req.senderName}</Text>
                        {req.type === 'match_invite' && (
                          <Text style={{ color: colors.primary, fontSize: 11, marginTop: 2 }}>
                            Maç Daveti: {req.roomId}
                          </Text>
                        )}
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pressable
                        onPress={() => rejectRequest(req)}
                        style={{
                          padding: 8,
                          backgroundColor: theme === 'dark' ? 'rgba(255,51,102,0.2)' : 'rgba(204,34,85,0.15)',
                          borderRadius: 8,
                        }}
                      >
                        <Ionicons name="close" size={20} color={colors.danger} />
                      </Pressable>
                      {req.type === 'match_invite' ? (
                        <Pressable
                          onPress={async () => {
                            await deleteDoc(doc(db, 'friendRequests', req.id));
                            setActiveTab('lobby');
                            navigation.navigate('MatchScreen', { mode: 'viewer', roomId: req.roomId });
                          }}
                          style={{
                            padding: 8,
                            paddingHorizontal: 12,
                            backgroundColor: theme === 'dark' ? 'rgba(0,212,255,0.2)' : 'rgba(0,136,187,0.15)',
                            borderRadius: 8,
                          }}
                        >
                          <Text style={{ color: colors.primary, fontWeight: 'bold' }}>{t.watch}</Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          onPress={() => acceptRequest(req)}
                          style={{
                            padding: 8,
                            backgroundColor: theme === 'dark' ? 'rgba(204,255,0,0.2)' : 'rgba(34,170,68,0.2)',
                            borderRadius: 8,
                          }}
                        >
                          <Ionicons name="checkmark" size={20} color={colors.success} />
                        </Pressable>
                      )}
                    </View>
                  </View>
                ))
              )}

              {incomingHistory.length > 0 && (
                <View style={[styles.historySection, { borderTopColor: colors.border }]}>
                  <Text style={[styles.historyTitle, { color: colors.textMuted }]}>{t.requestHistory}</Text>
                  {incomingHistory.map((req) => (
                    <View
                      key={req.id}
                      style={[
                        styles.userListItem,
                        { opacity: 0.4, paddingVertical: 10, backgroundColor: colors.inputBg, borderColor: colors.border },
                      ]}
                    >
                      <View>
                        <Text style={{ color: colors.text, fontSize: 15, fontWeight: 'bold' }}>
                          {req.senderName} {req.type === 'match_invite' ? '(Maç)' : ''}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 11 }}>{new Date(req.timestamp).toLocaleDateString()}</Text>
                      </View>
                      <View>
                        {req.status === 'accepted' ? (
                          <Text style={{ color: colors.success, fontWeight: 'bold', fontSize: 12 }}>{t.accepted}</Text>
                        ) : (
                          <Text style={{ color: colors.danger, fontWeight: 'bold', fontSize: 12 }}>{t.rejected}</Text>
                        )}
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

          {socialTab === 'add' && (
            <View style={{ marginTop: 10 }}>
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
                <TextInput
                  style={[styles.searchInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
                  placeholder={t.searchPlaceholder}
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  value={searchText}
                  onChangeText={setSearchText}
                  onSubmitEditing={handleSearchUser}
                  onFocus={() => {
                    onSearchFocus?.();
                  }}
                />
                <Pressable
                  style={[styles.searchButton, { backgroundColor: colors.primary }]}
                  onPress={handleSearchUser}
                  disabled={searching}
                >
                  {searching ? (
                    <ActivityIndicator color={theme === 'dark' ? '#000' : '#fff'} />
                  ) : (
                    <Ionicons name="search" size={20} color={theme === 'dark' ? '#000' : '#fff'} />
                  )}
                </Pressable>
              </View>

              {searchResults.length === 0 && searchText !== '' && !searching ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t.noResults}</Text>
              ) : (
                searchResults.map((usr) => {
                  const isSent = sentRequestsInSession.includes(usr.uid);
                  return (
                    <View key={usr.uid} style={[styles.userListItem, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                      <Pressable
                        onPress={() => setProfileDetailUser(usr)}
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, marginRight: 8, minWidth: 0 }}
                      >
                        <Image
                          source={{
                            uri: usr.aiAvatarUrl || usr.avatarUrl || 'https://cdn-icons-png.flaticon.com/512/4128/4128176.png',
                          }}
                          style={[{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.success }] as any}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={{ color: colors.text, fontSize: 16, fontWeight: 'bold' }} numberOfLines={1}>
                              {usr.username}
                            </Text>
                            <Text style={{ fontSize: 14 }}>{getFlag(usr.country)}</Text>
                          </View>
                          <Text style={{ color: colors.textMuted, fontSize: 11 }} numberOfLines={1}>
                            {usr.email}
                          </Text>
                        </View>
                      </Pressable>
                      <Pressable
                        style={[styles.addFriendButton, { backgroundColor: colors.success }, isSent && { backgroundColor: colors.inputBg }]}
                        onPress={() => !isSent && sendFriendRequest(usr)}
                        disabled={isSent}
                      >
                        <Text style={{ color: isSent ? colors.textMuted : '#000', fontWeight: 'bold', fontSize: 13 }}>
                          {isSent ? 'Gönderildi' : t.sendRequest}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })
              )}

              {outgoingHistory.length > 0 && (
                <View style={[styles.historySection, { borderTopColor: colors.border }]}>
                  <Text style={[styles.historyTitle, { color: colors.textMuted }]}>{t.sentRequests}</Text>
                  {outgoingHistory.map((req) => (
                    <View
                      key={req.id}
                      style={[
                        styles.userListItem,
                        { opacity: 0.4, paddingVertical: 10, backgroundColor: colors.inputBg, borderColor: colors.border },
                      ]}
                    >
                      <View>
                        <Text style={{ color: colors.text, fontSize: 15, fontWeight: 'bold' }}>
                          {req.receiverName} {req.type === 'match_invite' ? '(Maç)' : ''}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 11 }}>{new Date(req.timestamp).toLocaleDateString()}</Text>
                      </View>
                      <View>
                        {req.status === 'accepted' ? (
                          <Ionicons name="checkmark-circle" size={24} color={colors.success} />
                        ) : req.status === 'rejected' ? (
                          <Ionicons name="close-circle" size={24} color={colors.danger} />
                        ) : (
                          <Ionicons name="time" size={24} color={colors.primary} />
                        )}
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
