import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BrailleMiniCell } from '../../components/BrailleCell';
import { Colors } from '../../constants/theme';
import type { Lesson } from '../../types';

export type LessonDetailModalProps = {
  lesson: Lesson | null;
  onClose: () => void;
  onEdit: (lesson: Lesson) => void;
  onTogglePublish: (lesson: Lesson) => void;
  onDelete: (lessonId: string, title: string) => void;
};

export function LessonDetailModal({
  lesson,
  onClose,
  onEdit,
  onTogglePublish,
  onDelete,
}: LessonDetailModalProps) {
  if (!lesson) return null;

  return (
    <Modal
      visible={Boolean(lesson)}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <View style={styles.detailModalCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.detailModalTitle} numberOfLines={1}>
              {lesson.title}
            </Text>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          <Text style={styles.detailModalDesc}>{lesson.description}</Text>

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

          <Text style={styles.sectionHeaderSmall}>Content Items</Text>
          <ScrollView style={styles.contentScroll} showsVerticalScrollIndicator={false}>
            {lesson.content?.map((item, idx) => (
              <View key={idx} style={styles.contentDetailRow}>
                <View style={styles.contentDetailCharWrap}>
                  <Text style={styles.contentDetailChar}>
                    {item.character}
                  </Text>
                </View>
                <BrailleMiniCell pattern={item.braillePattern} size={11} />
                <View style={styles.contentDetailMeta}>
                  <Text style={styles.contentDetailPattern}>
                    Dots: [{item.braillePattern.join(', ')}]
                  </Text>
                  <Text style={styles.contentDetailExpl}>
                    {item.explanation || 'No explanation'}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>

          <View style={styles.modalActionsRow}>
            {/* Edit Action */}
            <Pressable
              style={styles.editBtn}
              onPress={() => {
                onClose();
                onEdit(lesson);
              }}
            >
              <Text style={styles.editBtnText}>✏️ Edit Lesson</Text>
            </Pressable>

            {/* Toggle Publish Action */}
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
                {lesson.isPublished ? 'Set as Draft' : 'Publish Lesson'}
              </Text>
            </Pressable>

            {/* Delete Action */}
            <Pressable
              style={styles.deleteBtn}
              onPress={() => onDelete(lesson._id, lesson.title)}
            >
              <Text style={styles.deleteBtnText}>Delete</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    padding: 16,
  },
  detailModalCard: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 20,
    maxHeight: '88%',
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.ink,
    flex: 1,
    marginRight: 8,
  },
  closeBtn: {
    padding: 4,
  },
  closeBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.muted,
  },
  detailModalDesc: {
    fontSize: 13,
    color: Colors.muted,
    marginTop: 4,
    lineHeight: 18,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: 12,
  },
  tag: {
    backgroundColor: '#F3EFEA',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.ink,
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
  sectionHeaderSmall: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.ink,
    marginTop: 6,
    marginBottom: 8,
  },
  contentScroll: {
    maxHeight: 200,
  },
  contentDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F2F0',
  },
  contentDetailCharWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Colors.purpleLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  contentDetailChar: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.purple,
  },
  contentDetailMeta: {
    flex: 1,
    marginLeft: 12,
  },
  contentDetailPattern: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ink,
  },
  contentDetailExpl: {
    fontSize: 11,
    color: Colors.muted,
    marginTop: 1,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
  },
  editBtn: {
    flex: 1,
    backgroundColor: Colors.purpleLight,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBtnText: {
    color: Colors.purple,
    fontSize: 12,
    fontWeight: '700',
  },
  togglePublishBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  togglePublishText: {
    fontSize: 12,
    fontWeight: '700',
  },
  deleteBtn: {
    backgroundColor: Colors.dangerLight,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: {
    color: Colors.danger,
    fontSize: 12,
    fontWeight: '700',
  },
});
