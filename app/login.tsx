import { useEffect, useState } from 'react';
import { Animated, Easing, ImageBackground, Platform, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { ActionButton, Card, ChoiceField, Field, Heading, Notice, Screen, SmallText } from '../components/ui';
import { VehicleGlyph } from '../components/VehicleVisuals';
import { COLORS } from '../lib/constants';
import { getErrorMessage } from '../lib/api';

export default function LoginScreen() {
  const { login, bootstrapError } = useAuth();
  const [busProgress] = useState(() => new Animated.Value(0));
  const [carProgress] = useState(() => new Animated.Value(0));
  const [brandProgress] = useState(() => new Animated.Value(0));
  const [formProgress] = useState(() => new Animated.Value(0));
  const [roadPulse] = useState(() => new Animated.Value(0));
  const [method, setMethod] = useState<'email' | 'phone'>('email');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';
    const entrance = Animated.parallel([
      Animated.timing(busProgress, {
        toValue: 1,
        duration: 900,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
      Animated.timing(carProgress, {
        toValue: 1,
        duration: 850,
        delay: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
      Animated.timing(brandProgress, {
        toValue: 1,
        duration: 650,
        delay: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
      Animated.timing(formProgress, {
        toValue: 1,
        duration: 750,
        delay: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
    ]);
    const roadAnimation = Animated.loop(Animated.sequence([
      Animated.timing(roadPulse, { toValue: 1, duration: 700, useNativeDriver }),
      Animated.timing(roadPulse, { toValue: 0, duration: 700, useNativeDriver }),
    ]));

    entrance.start();
    roadAnimation.start();
    return () => {
      entrance.stop();
      roadAnimation.stop();
    };
  }, [brandProgress, busProgress, carProgress, formProgress, roadPulse]);

  const submit = async () => {
    if (!identifier.trim() || !password) {
      setError(`Enter your ${method === 'phone' ? 'phone number' : 'email'} and password.`);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await login(identifier.trim(), password, method);
    } catch (loginError) {
      setError(getErrorMessage(loginError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <View style={styles.intro}>
        <ImageBackground
          source={require('../assets/images/cover-image.png')}
          style={styles.vehicleBanner}
          imageStyle={styles.vehicleBannerImage}
          resizeMode="cover"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Animated.View style={[styles.laneMarks, {
            opacity: roadPulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
          }]}>
            <View style={styles.laneMark} />
            <View style={styles.laneMark} />
            <View style={styles.laneMark} />
            <View style={styles.laneMark} />
          </Animated.View>
          <Animated.View
            style={[
              styles.bus,
              {
                opacity: busProgress,
                transform: [{
                  translateX: busProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-100, 0],
                  }),
                }],
              },
            ]}
          >
            <VehicleGlyph vehicleType="bus" size={64} />
          </Animated.View>
          <Animated.View
            style={[
              styles.car,
              {
                opacity: carProgress,
                transform: [{
                  translateX: carProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [100, 0],
                  }),
                }],
              },
            ]}
          >
            <VehicleGlyph vehicleType="car_sedan" size={58} />
          </Animated.View>
          <Text style={styles.bannerCaption}>Every journey, coordinated.</Text>
        </ImageBackground>
        <Animated.View style={{
          opacity: brandProgress,
          transform: [{ translateY: brandProgress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        }}>
          <Text style={{ color: COLORS.ink, fontSize: 30, fontWeight: '900' }}>PSG Transport</Text>
          <Text style={{ color: COLORS.muted, marginTop: 7, fontSize: 15 }}>Sign in to manage trips and transport services.</Text>
        </Animated.View>
      </View>
      <Animated.View style={{
        opacity: formProgress,
        transform: [{ translateY: formProgress.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
      }}>
        <Card>
          <Heading title="Welcome back" subtitle="Use your registered email or phone number." />
          {bootstrapError ? <Notice>{bootstrapError}</Notice> : null}
          {error ? <Notice>{error}</Notice> : null}
          <ChoiceField
            label="Sign in with"
            value={method}
            options={[['email', 'Email'], ['phone', 'Phone number']]}
            onChange={(value) => {
              setMethod(value as 'email' | 'phone');
              setIdentifier('');
              setError('');
            }}
          />
          <Field
            label={method === 'phone' ? 'Phone number' : 'Email'}
            value={identifier}
            onChangeText={setIdentifier}
            placeholder={method === 'phone' ? '+91 9876543210' : 'name@institute.edu'}
            keyboardType={method === 'phone' ? 'phone-pad' : 'email-address'}
            autoCapitalize="none"
            required
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            showPasswordToggle
            required
          />
          <ActionButton title={submitting ? 'Signing in...' : 'Sign in'} onPress={() => void submit()} disabled={submitting} />
          <SmallText>Forgot your password or need an account? Contact the transport office.</SmallText>
        </Card>
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: {
    paddingTop: 20,
    paddingBottom: 8,
  },
  vehicleBanner: {
    height: 164,
    marginBottom: 20,
    overflow: 'hidden',
    borderRadius: 24,
    backgroundColor: COLORS.ink,
    justifyContent: 'center',
  },
  vehicleBannerImage: {
    borderRadius: 24,
  },
  laneMarks: {
    position: 'absolute',
    top: 91,
    right: 0,
    left: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
  },
  laneMark: {
    width: 22,
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.accent,
  },
  bus: {
    position: 'absolute',
    top: 59,
    left: '14%',
  },
  car: {
    position: 'absolute',
    top: 66,
    right: '14%',
  },
  bannerCaption: {
    position: 'absolute',
    right: 0,
    bottom: 12,
    left: 0,
    color: COLORS.paper,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
});
