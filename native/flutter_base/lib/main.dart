import 'package:flutter/material.dart';

import 'app/app.dart';
import 'core/errors.dart';

void main() {
  installErrorHandlers();
  runApp(const OneClickApp());
}
