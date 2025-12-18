const express = require('express');
const Task = require('../models/Task');
const Event = require('../models/Event');
const authMiddleware = require('../middleware/authMiddleware');
const { organizerMiddleware } = require('../middleware/roleMiddleware');

const router = express.Router();

// Get all tasks for an event
router.get('/event/:eventId', authMiddleware, async (req, res) => {
  try {
    const tasks = await Task.find({ event: req.params.eventId })
      .populate('assignedTo.user', 'name email')
      .populate('assignedTo.assignedBy', 'name email')
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 });

    res.json(tasks);
  } catch (error) {
    console.error('Get tasks error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get user's assigned tasks
router.get('/my-tasks', authMiddleware, async (req, res) => {
  try {
    const tasks = await Task.find({
      'assignedTo.user': req.user._id
    })
      .populate('event', 'title date venue')
      .populate('assignedTo.assignedBy', 'name email')
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 });

    res.json(tasks);
  } catch (error) {
    console.error('Get my tasks error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get single task
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id)
      .populate('event', 'title date venue')
      .populate('assignedTo.user', 'name email')
      .populate('assignedTo.assignedBy', 'name email')
      .populate('createdBy', 'name email');

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    res.json(task);
  } catch (error) {
    console.error('Get task error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create task (organizers only)
router.post('/', authMiddleware, organizerMiddleware, async (req, res) => {
  try {
    const { eventId, assignedTo, ...taskData } = req.body;

    // Verify event exists and user has permission
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    const isAuthorized = event.organizers.some(
      org => org.user.toString() === req.user._id.toString() && org.permissions.canManageTasks
    );

    if (!isAuthorized) {
      return res.status(403).json({ message: 'Not authorized to create tasks for this event' });
    }

    const task = new Task({
      ...taskData,
      event: eventId,
      createdBy: req.user._id,
      assignedTo: assignedTo ? assignedTo.map(userId => ({
        user: userId,
        assignedBy: req.user._id
      })) : []
    });

    await task.save();

    const populatedTask = await Task.findById(task._id)
      .populate('event', 'title date venue')
      .populate('assignedTo.user', 'name email')
      .populate('assignedTo.assignedBy', 'name email')
      .populate('createdBy', 'name email');

    res.status(201).json({
      message: 'Task created successfully',
      task: populatedTask
    });
  } catch (error) {
    console.error('Create task error:', error);
    res.status(500).json({ message: 'Server error during task creation' });
  }
});

// Update task
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    // Check if user has permission to edit
    const event = await Event.findById(task.event);
    const isCreator = task.createdBy.toString() === req.user._id.toString();
    const isAuthorizedOrganizer = event.organizers.some(
      org => org.user.toString() === req.user._id.toString() && org.permissions.canManageTasks
    );

    if (!isCreator && !isAuthorizedOrganizer) {
      return res.status(403).json({ message: 'Not authorized to edit this task' });
    }

    const updatedTask = await Task.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    ).populate('event', 'title date venue')
     .populate('assignedTo.user', 'name email')
     .populate('assignedTo.assignedBy', 'name email')
     .populate('createdBy', 'name email');

    res.json({
      message: 'Task updated successfully',
      task: updatedTask
    });
  } catch (error) {
    console.error('Update task error:', error);
    res.status(500).json({ message: 'Server error during task update' });
  }
});

// Assign task to user
router.post('/:id/assign', authMiddleware, async (req, res) => {
  try {
    const { userId } = req.body;
    const task = await Task.findById(req.params.id);
    
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    // Check if user has permission to assign
    const event = await Event.findById(task.event);
    const isAuthorized = event.organizers.some(
      org => org.user.toString() === req.user._id.toString() && org.permissions.canManageTasks
    );

    if (!isAuthorized) {
      return res.status(403).json({ message: 'Not authorized to assign this task' });
    }

    // Check if already assigned
    const existingAssignment = task.assignedTo.find(
      assignment => assignment.user.toString() === userId
    );

    if (existingAssignment) {
      return res.status(400).json({ message: 'User is already assigned to this task' });
    }

    task.assignedTo.push({
      user: userId,
      assignedBy: req.user._id
    });

    await task.save();

    const populatedTask = await Task.findById(task._id)
      .populate('assignedTo.user', 'name email')
      .populate('assignedTo.assignedBy', 'name email');

    res.json({
      message: 'Task assigned successfully',
      task: populatedTask
    });
  } catch (error) {
    console.error('Assign task error:', error);
    res.status(500).json({ message: 'Server error during task assignment' });
  }
});

// Update task status (for assigned users)
router.put('/:id/status', authMiddleware, async (req, res) => {
  try {
    const { status, notes } = req.body;
    const task = await Task.findById(req.params.id);
    
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    // Find user's assignment
    const assignment = task.assignedTo.find(
      assignment => assignment.user.toString() === req.user._id.toString()
    );

    if (!assignment) {
      return res.status(403).json({ message: 'Not assigned to this task' });
    }

    assignment.status = status;
    if (notes) assignment.notes = notes;
    
    if (status === 'completed') {
      assignment.completedAt = new Date();
    }

    await task.save();

    const populatedTask = await Task.findById(task._id)
      .populate('assignedTo.user', 'name email')
      .populate('assignedTo.assignedBy', 'name email');

    res.json({
      message: 'Task status updated successfully',
      task: populatedTask
    });
  } catch (error) {
    console.error('Update task status error:', error);
    res.status(500).json({ message: 'Server error during status update' });
  }
});

// Upload attachment to task
router.post('/:id/attachments', authMiddleware, async (req, res) => {
  try {
    const { filename, url } = req.body;
    const task = await Task.findById(req.params.id);
    
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    // Check if user is assigned to this task
    const isAssigned = task.assignedTo.some(
      assignment => assignment.user.toString() === req.user._id.toString()
    );

    if (!isAssigned) {
      return res.status(403).json({ message: 'Not assigned to this task' });
    }

    task.attachments.push({
      filename,
      url,
      uploadedBy: req.user._id
    });

    await task.save();

    res.json({
      message: 'Attachment uploaded successfully',
      task
    });
  } catch (error) {
    console.error('Upload attachment error:', error);
    res.status(500).json({ message: 'Server error during attachment upload' });
  }
});

// Delete task
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    // Check if user has permission to delete
    const event = await Event.findById(task.event);
    const isCreator = task.createdBy.toString() === req.user._id.toString();
    const isAuthorizedOrganizer = event.organizers.some(
      org => org.user.toString() === req.user._id.toString() && org.permissions.canManageTasks
    );

    if (!isCreator && !isAuthorizedOrganizer) {
      return res.status(403).json({ message: 'Not authorized to delete this task' });
    }

    await Task.findByIdAndDelete(req.params.id);

    res.json({ message: 'Task deleted successfully' });
  } catch (error) {
    console.error('Delete task error:', error);
    res.status(500).json({ message: 'Server error during task deletion' });
  }
});

module.exports = router;
