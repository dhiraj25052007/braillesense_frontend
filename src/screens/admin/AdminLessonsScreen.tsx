import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BrailleMiniCell } from '../../components/BrailleCell';
import { Colors } from '../../constants/theme';
import type { Lesson } from '../../types';

export type AdminLessonsScreenProps = {
  lessons: Lesson[];
  loading: boolean;
  onOpenCreate: () => void;
  onOpenEdit: (lesson: Lesson) => void;
  onSelectLesson: (lesson: Lesson) => void;
  onTogglePublish: (lesson: Lesson) => void;
  onDeleteLesson: (lessonId: string, title: string) => void;
};

export function AdminLessonsScreen({
  lessons,
  loading,
  onOpenCreate,
  onOpenEdit,
  onSelectLesson,
  onTogglePublish,
  onDeleteLesson,
}: AdminLessonsScreenProps) {
  return (
    <>
      <View style={styles.headerRow}>
        <View style={styles.headerTextWrap}>
          <Text style={styles.pageTitle}>Lesson Management</Text>
          <Text style={styles.pageSubtitle}>
            Create, publish, edit, and organize Braille learning content.
          </Text>
        </View>
        <Pressable style={styles.newButton} onPress={onOpenCreate}>
          <Text style={styles.newButtonText}>+ Add Lesson</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.purple} />
          <Text style={styles.loadingMessage}>Loading lessons from server...</Text>
        </View>
      ) : lessons.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyIcon}>📭</Text>
          <Text style={styles.emptyTitle}>No lessons created yet</Text>
          <Text style={styles.emptySubtitle}>
            Tap "+ Add Lesson" to create your first Braille lesson.
          </Text>
        </View>
      ) : (
        lessons.map((lesson) => (
          <View key={lesson._id} style={styles.lessonManageCard}>
            <View style={styles.rowBetween}>
              <View style={styles.lessonCardLeft}>
                <Text style={styles.lessonCardTitle}>{lesson.title}</Text>
                <Text style={styles.lessonCardDesc} numberOfLines={2}>
                  {lesson.description}
                </Text>
              </View>
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: lesson.isPublished
                      ? Colors.mint
                      : Colors.yellowLight,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    {
                      color: lesson.isPublished ? Colors.green : Colors.yellow,
                    },
                  ]}
                >
                  {lesson.isPublished ? 'Published' : 'Draft'}
                </Text>
              </View>
            </View>

            <View style={styles.tagsRow}>
              <View style={styles.tag}>
                <Text style={styles.tagText}>{lesson.language}</Text>
              </View>
              <View style={styles.tag}>
                <Text style={styles.tagText}>{lesson.category}</Text>
              </View>
              <View style={styles.tag}>
                <Text style={styles.tagText}>{lesson.difficulty}</Text>
              </View>
              <View style={styles.tag}>
                <Text style={styles.tagText}>
                  {lesson.content?.length ?? 0}{' '}
                  {lesson.content?.length === 1 ? 'item' : 'items'}
                </Text>
              </View>
            </View>

            {lesson.content && lesson.content.length > 0 && (
              <View style={styles.itemsPreviewRow}>
                {lesson.content.slice(0, 6).map((item, idx) => (
                  <View key={idx} style={styles.contentChip}>
                    <Text style={styles.contentChipChar}>{item.character}</Text>
                    <BrailleMiniCell pattern={item.braillePattern} size={7} />
                  </View>
                ))}
              </View>
            )}

            <View style={styles.cardActionsRow}>
              {/* Details Action */}
              <Pressable
                style={styles.detailsBtn}
                onPress={() => onSelectLesson(lesson)}
              >
                <Text style={styles.detailsBtnText}>View Details</Text>
              </Pressable>

              {/* Edit Action - TASK 1 requirement */}
              <Pressable
                style={styles.editBtn}
                onPress={() => onOpenEdit(lesson)}
              >
                <Text style={styles.editBtnText}>✏️ Edit</Text>
              </Pressable>

              {/* Publish Toggle Action */}
              <Pressable
                style={[
                  styles.togglePublishBtn,
                  {
                    backgroundColor: lesson.isPublished
                      ? Colors.yellowLight
                      : Colors.mint,
                  },
                ]}
                onPress={() => onTogglePublish(lesson)}
              >
                <Text
                  style={[
                    styles.togglePublishText,
                    {
                      color: lesson.isPublished ? Colors.yellow : Colors.green,
                    },
                  ]}
                >
                  {lesson.isPublished ? 'Unpublish' : 'Publish'}
                </Text>
              </Pressable>

              {/* Delete Action */}
              <Pressable
                style={styles.deleteBtn}
                onPress={() => onDeleteLesson(lesson._id, lesson.title)}
              >
                <Text style={styles.deleteBtnText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
    </>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerTextWrap: {
    flex: 1,
    marginRight: 10,
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.ink,
  },
  pageSubtitle: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 2,
    lineHeight: 16,
  },
  newButton: {
    backgroundColor: Colors.purple,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  newButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingMessage: {
    marginTop: 12,
    fontSize: 13,
    color: Colors.muted,
  },
  emptyCard: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 10,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.muted,
    textAlign: 'center',
  },
  lessonManageCard: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  lessonCardLeft: {
    flex: 1,
    marginRight: 10,
  },
  lessonCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
  },
  lessonCardDesc: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 3,
    lineHeight: 16,
  },
  statusPill: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: 10,
  },
  tag: {
    backgroundColor: '#F3EFEA',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.ink,
  },
  itemsPreviewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  contentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.purpleLight,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  contentChipChar: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.purple,
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  detailsBtn: {
    flex: 1.2,
    backgroundColor: '#F0EBE5',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  detailsBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.ink,
  },
  editBtn: {
    flex: 1,
    backgroundColor: Colors.purpleLight,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  editBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.purple,
  },
  togglePublishBtn: {
    flex: 1.1,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  togglePublishText: {
    fontSize: 11,
    fontWeight: '700',
  },
  deleteBtn: {
    backgroundColor: Colors.dangerLight,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  deleteBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.danger,
  },
});
