const express = require('express');
const Announcement = require('../models/Announcement');
const Event = require('../models/Event');
const authMiddleware = require('../middleware/authMiddleware');
const { organizerMiddleware } = require('../middleware/roleMiddleware');

const router = express.Router();

// Get all announcements
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { eventId, type, page = 1, limit = 10 } = req.query;
    const query = { isVisible: true };
    
    if (eventId) query.event = eventId;
    if (type) query.type = type;

    const announcements = await Announcement.find(query)
      .populate('createdBy', 'name email')
      .populate('event', 'title date')
      .populate('comments.user', 'name email')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Announcement.countDocuments(query);

    res.json({
      announcements,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error('Get announcements error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get single announcement
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id)
      .populate('createdBy', 'name email')
      .populate('event', 'title date')
      .populate('comments.user', 'name email')
      .populate('reactions.user', 'name email');

    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found' });
    }

    // Mark as read by current user
    const isRead = announcement.readBy.some(
      read => read.user.toString() === req.user._id.toString()
    );

    if (!isRead) {
      announcement.readBy.push({
        user: req.user._id
      });
      await announcement.save();
    }

    res.json(announcement);
  } catch (error) {
    console.error('Get announcement error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create announcement (organizers only)
router.post('/', authMiddleware, organizerMiddleware, async (req, res) => {
  try {
    const { eventId, ...announcementData } = req.body;

    // If eventId is provided, verify event exists and user has permission
    if (eventId) {
      const event = await Event.findById(eventId);
      if (!event) {
        return res.status(404).json({ message: 'Event not found' });
      }

      const isAuthorized = event.organizers.some(
        org => org.user.toString() === req.user._id.toString()
      );

      if (!isAuthorized) {
        return res.status(403).json({ message: 'Not authorized to create announcements for this event' });
      }
    }

    const announcement = new Announcement({
      ...announcementData,
      event: eventId,
      createdBy: req.user._id
    });

    await announcement.save();

    const populatedAnnouncement = await Announcement.findById(announcement._id)
      .populate('createdBy', 'name email')
      .populate('event', 'title date');

    res.status(201).json({
      message: 'Announcement created successfully',
      announcement: populatedAnnouncement
    });
  } catch (error) {
    console.error('Create announcement error:', error);
    res.status(500).json({ message: 'Server error during announcement creation' });
  }
});

// Update announcement
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    
    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found' });
    }

    // Check if user has permission to edit
    const isCreator = announcement.createdBy.toString() === req.user._id.toString();
    
    let isAuthorized = isCreator;
    
    // If announcement is for an event, check event permissions
    if (announcement.event) {
      const event = await Event.findById(announcement.event);
      const isEventOrganizer = event.organizers.some(
        org => org.user.toString() === req.user._id.toString() && org.permissions.canEdit
      );
      isAuthorized = isCreator || isEventOrganizer;
    }

    if (!isAuthorized) {
      return res.status(403).json({ message: 'Not authorized to edit this announcement' });
    }

    const updatedAnnouncement = await Announcement.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    ).populate('createdBy', 'name email')
     .populate('event', 'title date')
     .populate('comments.user', 'name email');

    res.json({
      message: 'Announcement updated successfully',
      announcement: updatedAnnouncement
    });
  } catch (error) {
    console.error('Update announcement error:', error);
    res.status(500).json({ message: 'Server error during announcement update' });
  }
});

// Delete announcement
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    
    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found' });
    }

    // Check if user has permission to delete
    const isCreator = announcement.createdBy.toString() === req.user._id.toString();
    
    let isAuthorized = isCreator;
    
    // If announcement is for an event, check event permissions
    if (announcement.event) {
      const event = await Event.findById(announcement.event);
      const isEventOrganizer = event.organizers.some(
        org => org.user.toString() === req.user._id.toString() && org.permissions.canDelete
      );
      isAuthorized = isCreator || isEventOrganizer;
    }

    if (!isAuthorized) {
      return res.status(403).json({ message: 'Not authorized to delete this announcement' });
    }

    await Announcement.findByIdAndDelete(req.params.id);

    res.json({ message: 'Announcement deleted successfully' });
  } catch (error) {
    console.error('Delete announcement error:', error);
    res.status(500).json({ message: 'Server error during announcement deletion' });
  }
});

// Add comment to announcement
router.post('/:id/comments', authMiddleware, async (req, res) => {
  try {
    const { content } = req.body;
    const announcement = await Announcement.findById(req.params.id);
    
    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found' });
    }

    announcement.comments.push({
      user: req.user._id,
      content
    });

    await announcement.save();

    const populatedAnnouncement = await Announcement.findById(announcement._id)
      .populate('comments.user', 'name email');

    res.json({
      message: 'Comment added successfully',
      announcement: populatedAnnouncement
    });
  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ message: 'Server error during comment addition' });
  }
});

// Add reaction to announcement
router.post('/:id/reactions', authMiddleware, async (req, res) => {
  try {
    const { reaction } = req.body;
    const announcement = await Announcement.findById(req.params.id);
    
    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found' });
    }

    // Check if user already reacted
    const existingReaction = announcement.reactions.find(
      r => r.user.toString() === req.user._id.toString()
    );

    if (existingReaction) {
      existingReaction.reaction = reaction;
    } else {
      announcement.reactions.push({
        user: req.user._id,
        reaction
      });
    }

    await announcement.save();

    const populatedAnnouncement = await Announcement.findById(announcement._id)
      .populate('reactions.user', 'name email');

    res.json({
      message: 'Reaction added successfully',
      announcement: populatedAnnouncement
    });
  } catch (error) {
    console.error('Add reaction error:', error);
    res.status(500).json({ message: 'Server error during reaction addition' });
  }
});

// Mark announcement as read
router.post('/:id/read', authMiddleware, async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    
    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found' });
    }

    // Check if already read
    const isRead = announcement.readBy.some(
      read => read.user.toString() === req.user._id.toString()
    );

    if (!isRead) {
      announcement.readBy.push({
        user: req.user._id
      });
      await announcement.save();
    }

    res.json({ message: 'Announcement marked as read' });
  } catch (error) {
    console.error('Mark as read error:', error);
    res.status(500).json({ message: 'Server error during marking as read' });
  }
});

// Get unread announcements count
router.get('/unread/count', authMiddleware, async (req, res) => {
  try {
    const count = await Announcement.countDocuments({
      isVisible: true,
      readBy: { $not: { $elemMatch: { user: req.user._id } } }
    });

    res.json({ unreadCount: count });
  } catch (error) {
    console.error('Get unread count error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
