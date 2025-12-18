const express = require('express');
const Event = require('../models/Event');
const User = require('../models/User');
const authMiddleware = require('../middleware/authMiddleware');
const { organizerMiddleware } = require('../middleware/roleMiddleware');

const router = express.Router();

// Get all events (public)
router.get('/', async (req, res) => {
  try {
    const { category, status, page = 1, limit = 10 } = req.query;
    const query = { isPublic: true };
    
    if (category) query.category = category;
    if (status) query.status = status;

    const events = await Event.find(query)
      .populate('organizer', 'name email')
      .populate('organizers.user', 'name email')
      .sort({ date: 1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Event.countDocuments(query);

    res.json({
      events,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error('Get events error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get single event
router.get('/:id', async (req, res) => {
  try {
    const event = await Event.findById(req.params.id)
      .populate('organizer', 'name email organization')
      .populate('organizers.user', 'name email')
      .populate('participants.user', 'name email')
      .populate('chatMessages.user', 'name email');

    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    res.json(event);
  } catch (error) {
    console.error('Get event error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create event (organizers only)
router.post('/', authMiddleware, organizerMiddleware, async (req, res) => {
  try {
    const eventData = {
      ...req.body,
      organizer: req.user._id,
      organizers: [{
        user: req.user._id,
        role: 'admin',
        permissions: {
          canEdit: true,
          canDelete: true,
          canManageTasks: true
        }
      }]
    };

    const event = new Event(eventData);
    await event.save();

    const populatedEvent = await Event.findById(event._id)
      .populate('organizer', 'name email')
      .populate('organizers.user', 'name email');

    res.status(201).json({
      message: 'Event created successfully',
      event: populatedEvent
    });
  } catch (error) {
    console.error('Create event error:', error);
    res.status(500).json({ message: 'Server error during event creation' });
  }
});

// Update event
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Check if user has permission to edit
    const isOrganizer = event.organizer.toString() === req.user._id.toString();
    const isAuthorizedOrganizer = event.organizers.some(
      org => org.user.toString() === req.user._id.toString() && org.permissions.canEdit
    );

    if (!isOrganizer && !isAuthorizedOrganizer) {
      return res.status(403).json({ message: 'Not authorized to edit this event' });
    }

    const updatedEvent = await Event.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    ).populate('organizer', 'name email')
     .populate('organizers.user', 'name email');

    res.json({
      message: 'Event updated successfully',
      event: updatedEvent
    });
  } catch (error) {
    console.error('Update event error:', error);
    res.status(500).json({ message: 'Server error during event update' });
  }
});

// Delete event
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Check if user has permission to delete
    const isOrganizer = event.organizer.toString() === req.user._id.toString();
    const isAuthorizedOrganizer = event.organizers.some(
      org => org.user.toString() === req.user._id.toString() && org.permissions.canDelete
    );

    if (!isOrganizer && !isAuthorizedOrganizer) {
      return res.status(403).json({ message: 'Not authorized to delete this event' });
    }

    await Event.findByIdAndDelete(req.params.id);

    res.json({ message: 'Event deleted successfully' });
  } catch (error) {
    console.error('Delete event error:', error);
    res.status(500).json({ message: 'Server error during event deletion' });
  }
});

// RSVP to event
router.post('/:id/rsvp', authMiddleware, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Check if already registered
    const existingParticipant = event.participants.find(
      p => p.user.toString() === req.user._id.toString()
    );

    if (existingParticipant) {
      return res.status(400).json({ message: 'Already registered for this event' });
    }

    // Check if event is full
    if (event.participants.length >= event.maxParticipants) {
      return res.status(400).json({ message: 'Event is full' });
    }

    // Check registration deadline
    if (event.registrationDeadline && new Date() > event.registrationDeadline) {
      return res.status(400).json({ message: 'Registration deadline has passed' });
    }

    event.participants.push({
      user: req.user._id,
      status: 'rsvp'
    });

    await event.save();

    // Add to user's event history
    await User.findByIdAndUpdate(req.user._id, {
      $push: {
        eventHistory: {
          eventId: event._id,
          status: 'rsvp'
        }
      }
    });

    res.json({ message: 'Successfully registered for event' });
  } catch (error) {
    console.error('RSVP error:', error);
    res.status(500).json({ message: 'Server error during RSVP' });
  }
});

// Cancel RSVP
router.delete('/:id/rsvp', authMiddleware, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    event.participants = event.participants.filter(
      p => p.user.toString() !== req.user._id.toString()
    );

    await event.save();

    // Remove from user's event history
    await User.findByIdAndUpdate(req.user._id, {
      $pull: {
        eventHistory: {
          eventId: event._id
        }
      }
    });

    res.json({ message: 'RSVP cancelled successfully' });
  } catch (error) {
    console.error('Cancel RSVP error:', error);
    res.status(500).json({ message: 'Server error during RSVP cancellation' });
  }
});

// Add message to event chat
router.post('/:id/chat', authMiddleware, async (req, res) => {
  try {
    const { message, isVote } = req.body;
    const event = await Event.findById(req.params.id);
    
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Check if user is organizer or participant
    const isOrganizer = event.organizers.some(
      org => org.user.toString() === req.user._id.toString()
    );
    const isParticipant = event.participants.some(
      p => p.user.toString() === req.user._id.toString()
    );

    if (!isOrganizer && !isParticipant) {
      return res.status(403).json({ message: 'Not authorized to post in this event chat' });
    }

    event.chatMessages.push({
      user: req.user._id,
      message,
      isVote: isVote || false
    });

    await event.save();

    const populatedEvent = await Event.findById(event._id)
      .populate('chatMessages.user', 'name email');

    res.json({
      message: 'Message added successfully',
      chatMessage: populatedEvent.chatMessages[populatedEvent.chatMessages.length - 1]
    });
  } catch (error) {
    console.error('Add chat message error:', error);
    res.status(500).json({ message: 'Server error during message posting' });
  }
});

// Vote on chat message
router.post('/:id/chat/:messageId/vote', authMiddleware, async (req, res) => {
  try {
    const { vote } = req.body;
    const event = await Event.findById(req.params.id);
    
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    const message = event.chatMessages.id(req.params.messageId);
    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Check if user already voted
    const existingVote = message.votes.find(
      v => v.user.toString() === req.user._id.toString()
    );

    if (existingVote) {
      existingVote.vote = vote;
    } else {
      message.votes.push({
        user: req.user._id,
        vote
      });
    }

    await event.save();

    res.json({ message: 'Vote recorded successfully' });
  } catch (error) {
    console.error('Vote error:', error);
    res.status(500).json({ message: 'Server error during voting' });
  }
});

// Add organizer to event
router.post('/:id/organizers', authMiddleware, async (req, res) => {
  try {
    const { userId, role, permissions } = req.body;
    const event = await Event.findById(req.params.id);
    
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Check if current user is admin
    const isAdmin = event.organizers.some(
      org => org.user.toString() === req.user._id.toString() && org.role === 'admin'
    );

    if (!isAdmin) {
      return res.status(403).json({ message: 'Only admins can add organizers' });
    }

    // Check if user already exists
    const existingOrganizer = event.organizers.find(
      org => org.user.toString() === userId
    );

    if (existingOrganizer) {
      return res.status(400).json({ message: 'User is already an organizer' });
    }

    event.organizers.push({
      user: userId,
      role: role || 'member',
      permissions: permissions || {
        canEdit: false,
        canDelete: false,
        canManageTasks: false
      }
    });

    await event.save();

    const populatedEvent = await Event.findById(event._id)
      .populate('organizers.user', 'name email');

    res.json({
      message: 'Organizer added successfully',
      event: populatedEvent
    });
  } catch (error) {
    console.error('Add organizer error:', error);
    res.status(500).json({ message: 'Server error during organizer addition' });
  }
});

module.exports = router;
